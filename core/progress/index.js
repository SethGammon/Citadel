'use strict';

const observations = require('../observations');
const { readDecisionSummary } = require('../hooks/decision-guidance');
const { createWork } = require('./work');
const { check, count, exact, iso, journal, slug } = require('./store');
const { append, decide, describeTrial, FOCUS, METRICS, validTrial } = require('./trials');
const { review, brief } = require('./report');

const initial = () => ({ schema: 1, revision: 0, snapshot: null, history: [], trials: [] });

function point(scan) {
  const { count, first, retried, failed, unknown, extra } = scan.ci;
  return { at: scan.captured_at, count, first, retried, failed, unknown, extra };
}

function validPoint(p) {
  return exact(p, ['at', 'count', 'first', 'retried', 'failed', 'unknown', 'extra']) && iso(p.at) &&
    [p.count, p.first, p.retried, p.failed, p.unknown].every(n => count(n, 20)) && p.count > 0 &&
    p.count === p.first + p.retried + p.failed + p.unknown && count(p.extra, 200000);
}

function validate(s) {
  return exact(s, ['schema', 'revision', 'snapshot', 'history', 'trials']) && s.schema === 1 &&
    count(s.revision, Number.MAX_SAFE_INTEGER) && (s.snapshot === null ||
    (observations.validateSnapshot(s.snapshot) && !s.snapshot.demo)) &&
    Array.isArray(s.history) && s.history.length <= 90 && s.history.every(validPoint) &&
    Array.isArray(s.trials) && s.trials.length <= 250 && s.trials.every(validTrial) &&
    new Set(s.trials.map(t => t.id)).size === s.trials.length;
}

function createProgress({ project, home, now = Date.now, collect = observations.collect, api, decisions = readDecisionSummary }) {
  const db = journal({ project, home, name: 'progress', initial, validate });
  const time = () => new Date(now()).toISOString();

  function report(state = db.load()) {
    const at = now();
    return review({ state, scan: state.snapshot && observations.summarize(state.snapshot),
      decisions: decisions(db.root, { now: at }), work: createWork({ project: db.root, home, api, now }).summary(), now: at });
  }

  async function scan(limit = 20) {
    check(count(limit, 20) && limit > 0, 'INVALID_ARGUMENTS');
    const s = db.load();
    const snapshot = await collect({ previous: s.snapshot, limit, now: () => new Date(now()) });
    check(observations.validateSnapshot(snapshot) && !snapshot.demo, 'INVALID_OBSERVATION');
    s.snapshot = snapshot;
    const current = point(observations.summarize(snapshot));
    // Retain at most one nonempty window per UTC date. These overlapping
    // windows are for trend inspection only. Never add them together.
    if (current.count) s.history = s.history.filter(p => p.at.slice(0, 10) !== current.at.slice(0, 10))
      .slice(-89).concat(current);
    db.save(s);
    return report(s);
  }

  function start({ id, focus, metric, cases, signer = null }) {
    const s = db.load();
    check(slug(id) && !FOCUS.includes(id) && FOCUS.includes(focus) && METRICS.includes(metric), 'INVALID_ARGUMENTS');
    check(!s.trials.some(t => t.id === id), 'DUPLICATE_ID');
    check(!s.trials.some(t => !t.decision), 'TRIAL_ACTIVE');
    let pin = null;
    if (observations.SOURCES.some(source => source.id === focus)) {
      const row = s.snapshot?.upstream.find(u => u.id === focus);
      check(row && row.sha && !row.reason, 'MISSING_REFERENCE');
      pin = row.sha;
    }
    const trial = { id, focus, metric, pin, signer, cases, followups: null, runs: [], started: time(),
      decision: null, decided: null, restored: null };
    check(validTrial(trial), 'INVALID_PLAN');
    s.trials.push(trial);
    db.save(s);
    return describeTrial(trial);
  }

  function change(id, mutate) {
    const s = db.load();
    const t = s.trials.find(t => t.id === id);
    check(t, 'TRIAL_MISSING');
    mutate(t);
    db.save(s);
    return describeTrial(t);
  }

  return {
    report, scan, start,
    gate(id, stage = 'review') {
      check(['review', 'retention'].includes(stage), 'INVALID_ARGUMENTS');
      const trial = db.load().trials.find(t => t.id === id);
      check(trial, 'TRIAL_MISSING');
      const { verdict, reason, change, verifier, next } = describeTrial(trial);
      return { schema: 1, id, stage, verdict, reason, change, verifier, next,
        pass: verdict === (stage === 'retention' ? 'retained' : 'review') };
    },
    record: (id, row) => change(id, trial => append(trial, { ...row, at: time() })),
    ingest: (id, rows) => change(id, trial => {
      for (const row of rows) {
        append(trial, { ...row, at: time() });
        // Preserve the first safety stop even when a runner kept producing
        // results. Never discard it because a later slot is already closed.
        if (['stop', 'rollback'].includes(describeTrial(trial).verdict)) break;
      }
    }),
    decide: (id, decision, followups) => change(id, trial => decide(trial, decision, time(), followups)),
    brief: key => {
      const markdown = brief(report(), key);
      check(markdown, 'MISSING_REFERENCE');
      return { markdown };
    },
  };
}

module.exports = { createProgress };
