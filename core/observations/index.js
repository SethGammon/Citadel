'use strict';

const { CITADEL, collect } = require('./github');
const { SOURCES } = require('./sources');
const { MAX_RUNS, validateSnapshot } = require('./schema');

const failed = result => ['failure', 'timed_out', 'startup_failure'].includes(result);
function explainJobs(jobs) {
  if (!jobs) return 'First attempt unavailable';
  const failures = jobs.filter(j => failed(j.result)).length;
  const cancelled = jobs.filter(j => j.result === 'cancelled').length;
  const other = jobs.filter(j => !failed(j.result) && !['cancelled', 'success', 'skipped'].includes(j.result)).length;
  const facts = [];
  if (failures) facts.push(failures + (failures === 1 ? ' failed job' : ' failed jobs'));
  if (cancelled) facts.push(cancelled + ' cancelled');
  if (other) facts.push(other + ' other or pending');
  return facts.join(', ') || 'No failed or cancelled job observed';
}

function summarizeCi({ limit, runs, reason }, demo) {
  const times = runs.map(r => Date.parse(r.at));
  const cases = [];
  let first = 0, retried = 0, failures = 0, unknown = 0, extra = 0;
  for (const r of runs) {
    extra += r.attempts - 1;
    if (r.result === 'success' && r.attempts === 1) { first++; continue; }
    if (r.result === 'success') retried++;
    else if (failed(r.result)) failures++;
    else unknown++;
    const url = 'https://github.com/' + CITADEL + '/actions/runs/' + r.id;
    const jobs = (r.jobs || []).filter(j => !['success', 'skipped'].includes(j.result)).map(j => ({
      id: j.id, result: j.result, url: demo ? null : url + '/job/' + j.id,
    }));
    cases.push({
      id: r.id, sha: r.sha, pr: r.pr, attempts: r.attempts, result: r.result, initial: explainJobs(r.jobs),
      url: demo ? null : url + '/attempts/1', final_url: demo ? null : url + '/attempts/' + r.attempts,
      jobs, reason: r.reason,
    });
  }
  const incomplete = cases.some(c => c.reason || c.jobs.some(j => j.result === 'pending'));
  const status = !runs.length ? 'unavailable' : unknown || incomplete ? 'partial' : 'complete';
  return {
    status, reason: reason || (incomplete ? 'incomplete_jobs' : unknown ? 'unknown_outcomes' : null),
    limit, count: runs.length, first, retried, failed: failures, unknown, extra,
    newest: times.length ? new Date(Math.max(...times)).toISOString() : null,
    oldest: times.length ? new Date(Math.min(...times)).toISOString() : null, cases,
  };
}

function summarize(snapshot) {
  if (!validateSnapshot(snapshot)) throw new TypeError('Invalid observation snapshot.');
  const { demo, captured_at } = snapshot;
  const ci = summarizeCi(snapshot.ci, demo);
  const upstream = snapshot.upstream.map((row, i) => {
    const { repo, path, interest, proposal } = SOURCES[i];
    const root = 'https://github.com/' + repo;
    const status = row.reason ? 'unknown' : row.sha !== row.previous_sha ? 'changed' :
      row.baseline ? 'baseline' : 'unchanged';
    return {
      ...row, repo, path, interest, proposal, status,
      url: demo || !row.sha ? null : root + '/commit/' + row.sha,
      compare_url: demo || status !== 'changed' ? null : root + '/compare/' + row.previous_sha + '...' + row.sha,
    };
  });
  const missing = upstream.filter(item => item.status === 'unknown').length;
  const status = ci.status === 'unavailable' && missing === upstream.length ? 'unavailable' :
    ci.status !== 'complete' || missing ? 'partial' : 'complete';
  return { schema: 1, demo, captured_at, status, ci, upstream };
}

// Offline fixture. No live URLs for hypothetical jobs or changes.
function demoSnapshot() {
  const at = '2026-01-01T00:00:00.000Z';
  const runs = [5, 4, 3, 2, 1].map(id => ({
    id, sha: String(id).repeat(40), pr: id, at, attempts: id === 4 ? 2 : 1,
    result: id === 2 ? 'failure' : 'success',
    jobs: id === 4 ? [{ id: 40, result: 'failure' }] : id === 2 ? [{ id: 20, result: 'cancelled' }] : null,
    reason: null,
  }));
  const upstream = SOURCES.map((source, i) => ({
    id: source.id, sha: i ? source.pin : 'a'.repeat(40), previous_sha: source.pin, baseline: false,
    committed_at: at, license: source.license, reason: null,
  }));
  return { schema: 1, demo: true, captured_at: at, ci: { limit: runs.length, runs, reason: null }, upstream };
}

module.exports = { collect, summarize, validateSnapshot, demoSnapshot, SOURCES, MAX_RUNS };
