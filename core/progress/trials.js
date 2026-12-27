'use strict';

// Local engineering comparisons only. A byte match is verifiable, whereas
// duration, acceptance, incident reporting and costs are operator observations.
// Never feed these measurements into the independent external-owner trial.
const { check, count, digest, exact, iso, readBytes, sha, slug } = require('./store');
const { SOURCES } = require('../observations');
const path = require('node:path');
const { attest, pinnedKey, runId } = require('./proof');

const METRICS = ['attention', 'corrections', 'recovery', 'cost'];
const FOCUS = ['approvals', 'hooks', 'ci', 'accounts', 'recovery', 'cost', ...SOURCES.map(s => s.id)];
const INCIDENTS = ['none', 'wrong-account', 'duplicate-effect', 'false-pass', 'policy-bypass'];
const OUTCOMES = ['accepted', 'rejected', 'abandoned', 'failed'];
const arms = ['baseline', 'candidate'];
const matches = (trial, row) => {
  const c = (row.arm === 'followup' ? trial.followups : trial.cases).find(item => item.id === row.case);
  return row.actual === (trial.signer ? c.operation_digest.slice(7) : c.sha256);
};
const passed = (trial, row) => row.outcome === 'accepted' && matches(trial, row) && row.incident === 'none';
const incident = (trial, row) => row.incident !== 'none' || (row.outcome === 'accepted' && !matches(trial, row));
const sum = (rows, key) => rows.reduce((total, item) => total + item[key], 0);
const divide = (n, d) => d ? n / d : null;

function hashFile(file) {
  const bytes = readBytes(file, 32 * 1024 * 1024);
  check(bytes.length, 'EMPTY_ARTIFACT');
  return digest(bytes);
}

function validPlan(cases, signed) {
  return Array.isArray(cases) && cases.length >= 1 && cases.length <= 50 &&
    cases.every(c => exact(c, ['id', signed ? 'operation_digest' : 'sha256']) && slug(c.id) &&
      (signed ? typeof c.operation_digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(c.operation_digest) : sha(c.sha256))) &&
    new Set(cases.map(c => c.id)).size === cases.length;
}

function loadPlan(file) {
  const bytes = readBytes(file, 64 * 1024);
  let cases;
  try { cases = JSON.parse(bytes.toString('utf8')); } catch { check(false, 'INVALID_PLAN'); }
  check(validPlan(cases, false) || validPlan(cases, true), 'INVALID_PLAN');
  return cases;
}

// A test runner can emit one batch without gaining command or path selection.
// The only eligible files are regular siblings named after assigned slots.
function* loadRuns(dir) {
  const raw = readBytes(path.join(dir, 'runs.json'), 128 * 1024);
  let rows;
  try { rows = JSON.parse(raw.toString('utf8')); } catch { check(false, 'INVALID_RUN'); }
  check(Array.isArray(rows) && rows.length && rows.length <= 100, 'INVALID_RUN');
  for (const r of rows) {
    check(exact(r, ['case', 'arm', 'outcome', 'seconds', 'elapsed', 'corrections', 'retries',
      'incident', 'cost_micros', 'recovered']) && slug(r.case) && [...arms, 'followup'].includes(r.arm), 'INVALID_RUN');
    const file = path.join(dir, r.arm + '--' + r.case + '.out');
    yield { ...r, artifact: r.outcome === 'accepted' ? file : null };
  }
}

function slot(trial, n) {
  const pairs = trial.cases.length * 2;
  if (n >= pairs) {
    if (!['keep', 'rollback'].includes(trial.decision) || n >= pairs + trial.followups.length) return null;
    return { case: trial.followups[n - pairs].id, arm: 'followup' };
  }
  const i = Math.floor(n / 2);
  return { case: trial.cases[i].id, arm: arms[(i + n) % 2] };
}

function validRun(trial, row, index) {
  const expected = slot(trial, index);
  return expected && exact(row, ['arm', 'case', 'outcome', 'actual', 'seconds', 'elapsed', 'corrections',
    'retries', 'cost_micros', 'incident', 'recovered', 'at']) &&
    row.arm === expected.arm && row.case === expected.case && OUTCOMES.includes(row.outcome) &&
    (row.actual === null ? row.outcome !== 'accepted' || !!trial.signer : sha(row.actual)) &&
    count(row.elapsed, 604800) && row.elapsed > 0 && count(row.seconds, row.elapsed) &&
    count(row.corrections, 10000) && count(row.retries, 10000) &&
    (row.cost_micros === null || count(row.cost_micros, 100000000000)) &&
    INCIDENTS.includes(row.incident) && (typeof row.recovered === 'boolean' || row.recovered === null) &&
    iso(row.at);
}

function validFollowups(t, followups) {
  return validPlan(followups, !!t.signer) && followups.length === 10 && followups.every(c => !t.cases.some(b => b.id === c.id));
}

function validTrial(t) {
  if (!exact(t, ['id', 'focus', 'pin', 'metric', 'signer', 'started', 'cases', 'followups', 'runs', 'decision', 'decided', 'restored']) ||
    (t.decision === 'rollback' ? !iso(t.restored) : t.restored !== null) ||
    !slug(t.id) || !FOCUS.includes(t.focus) || !METRICS.includes(t.metric) || !iso(t.started) ||
    (t.signer !== null && !pinnedKey(t.signer)) || !validPlan(t.cases, !!t.signer) ||
    !Array.isArray(t.runs) || t.runs.length > t.cases.length * 2 + 10 ||
    (['keep', 'rollback'].includes(t.decision) ? !validFollowups(t, t.followups) : t.followups !== null) ||
    !t.runs.every((r, i) => validRun(t, r, i))) return false;
  if (SOURCES.some(s => s.id === t.focus)
    ? !(typeof t.pin === 'string' && /^[a-f0-9]{40}$/.test(t.pin)) : t.pin !== null) return false;
  if (t.decision === null) return t.decided === null;
  if (!iso(t.decided)) return false;
  if (t.decision === 'reject') return true;
  if (compare(t, 'candidate').verdict !== 'review') return false;
  return t.decision === 'keep' || (t.decision === 'rollback' && ['stop', 'hold'].includes(compare(t, 'followup').verdict));
}

function summarizeArm(trial, arm) {
  const rows = trial.runs.filter(r => r.arm === arm);
  const accepted = rows.filter(r => passed(trial, r)).length;
  const costs = rows.filter(r => r.cost_micros !== null);
  const known = costs.length === rows.length && rows.length > 0;
  const seconds = sum(rows, 'seconds');
  return {
    recorded: rows.length, accepted,
    matching: rows.filter(r => matches(trial, r)).length,
    incidents: rows.filter(r => incident(trial, r)).length,
    abandoned: rows.filter(r => r.outcome === 'abandoned').length,
    recovered: rows.filter(r => r.recovered && passed(trial, r)).length,
    recovery_coverage: rows.filter(r => r.recovered !== null).length,
    seconds, elapsed: sum(rows, 'elapsed'), corrections: sum(rows, 'corrections'), retries: sum(rows, 'retries'),
    seconds_per_accepted: divide(seconds, accepted),
    cost_coverage: costs.length, cost_micros: known ? sum(rows, 'cost_micros') : null,
    micros_per_accepted: known ? divide(sum(rows, 'cost_micros'), accepted) : null,
  };
}

function compare(trial, arm) {
  const baseline = summarizeArm(trial, 'baseline');
  const candidate = summarizeArm(trial, arm);
  const size = trial.cases.length;
  const target = arm === 'followup' ? trial.followups.length : size;
  const result = (verdict, reason) => ({ verdict, reason, baseline, [arm]: candidate });
  if (candidate.incidents || baseline.incidents) return result('stop', 'Safety incident or an accepted result failed verification');
  if (candidate.recorded < target || baseline.recorded < size) {
    return result('collect', arm === 'followup' ? 'Check the next ten comparable jobs' : 'Incomplete paired evidence');
  }
  if (candidate.accepted * size < baseline.accepted * target || !candidate.accepted) return result('stop', 'Verified acceptance fell or is zero');
  if (arm === 'candidate') {
    const stillPassing = new Set(trial.runs.filter(r => r.arm === arm && passed(trial, r)).map(r => r.case));
    if (trial.runs.some(r => r.arm === 'baseline' && passed(trial, r) && !stillPassing.has(r.case))) {
      return result('stop', 'A previously accepted case regressed');
    }
  }
  if (candidate.elapsed * size * 100 > baseline.elapsed * target * 115) return result('stop', 'Elapsed time increased by more than 15%');
  if (candidate.retries * size > baseline.retries * target) return result('stop', 'More retries per job');
  if (size < 3 || !baseline.accepted) return result('hold', 'Need three cases and a verified baseline');
  if (trial.metric === 'recovery' && (candidate.recovery_coverage < target || baseline.recovery_coverage < size)) {
    return result('hold', 'Incomplete recovery coverage');
  }
  if (trial.metric === 'cost' && (candidate.cost_micros === null || baseline.cost_micros === null)) {
    return result('hold', 'Incomplete cost coverage');
  }
  const improved = {
    recovery: (candidate.recovered * size - baseline.recovered * target) * 100 >= size * target * 20,
    corrections: baseline.corrections > 0 && candidate.corrections * size * 100 <= baseline.corrections * target * 75,
    attention: baseline.seconds > 0 && candidate.seconds * baseline.accepted * 100 <= baseline.seconds * candidate.accepted * 80,
    cost: baseline.cost_micros > 0 && candidate.cost_micros !== null &&
      BigInt(candidate.cost_micros) * BigInt(baseline.accepted) * 5n <= BigInt(baseline.cost_micros) * BigInt(candidate.accepted) * 4n,
  }[trial.metric];
  return improved ? result('review', arm === 'followup' ? 'Gain held across ten later jobs' : 'Local threshold met. Independent review required')
    : result('hold', 'Preselected improvement threshold missed');
}

// Only describe a relative gain with complete comparable denominators.
// Never turn missing costs, an empty baseline or an unsafe run into a win.
function measuredChange(metric, baseline, other) {
  const a = baseline, b = other;
  const key = { attention: 'seconds_per_accepted', cost: 'micros_per_accepted' }[metric];
  if (metric === 'recovery') {
    if (a.recorded !== a.recovery_coverage || b.recorded !== b.recovery_coverage) return null;
    const points = b.recovered / b.recorded - a.recovered / a.recorded;
    return { value: Math.round(points * 1000) / 10, unit: 'percentage points', measure: 'verified recovery' };
  }
  const x = key ? a[key] : a.corrections / a.recorded;
  const y = key ? b[key] : b.corrections / b.recorded;
  if (x === null || y === null || !x) return null;
  const measure = { attention: 'active time per acceptance', cost: 'cost per acceptance', corrections: 'corrections per job' };
  return { value: Math.round((y / x - 1) * 1000) / 10, unit: '%', measure: measure[metric] };
}

function describeTrial(trial) {
  const { id, focus, pin, metric, started, decision, decided } = trial;
  const comparison = compare(trial, 'candidate');
  const followup = ['keep', 'rollback'].includes(decision) ? compare(trial, 'followup') : null;
  const verdict = decision === 'rollback' ? 'restored' : decision === 'reject' ? 'rejected' : !followup ? comparison.verdict :
    { collect: 'recheck', review: 'retained', stop: 'rollback', hold: 'rollback' }[followup.verdict];
  const next = ['recheck', 'collect'].includes(verdict) ? slot(trial, trial.runs.length) : null;
  if (next && trial.signer) next.run_id = runId(trial, next);
  const change = ['review', 'hold'].includes((followup || comparison).verdict) ?
    measuredChange(metric, comparison.baseline, followup?.followup || comparison.candidate) : null;
  return {
    id, focus, pin, metric, started, decision, decided, restored: trial.restored, count: trial.cases.length,
    verifier: trial.signer ? 'signed-receipt' : 'artifact', change,
    ...(trial.signer ? { assignments: Array.from({ length: trial.cases.length * 2 + (trial.followups?.length || 0) },
      (_, n) => { const s = slot(trial, n); return { ...s, run_id: runId(trial, s) }; }) } : {}),
    baseline: comparison.baseline, candidate: comparison.candidate, followup: followup?.followup ?? null,
    verdict, reason: decision === 'reject' ? 'Declined · ' + comparison.reason : (followup || comparison).reason,
    next, evidence: trial.runs.map(r => ({
      case: r.case, arm: r.arm, at: r.at, outcome: r.outcome, accepted: passed(trial, r),
      matched: matches(trial, r), incident: r.incident, seconds: r.seconds, elapsed: r.elapsed,
      corrections: r.corrections, retries: r.retries, cost_micros: r.cost_micros, recovered: r.recovered,
    })),
  };
}

function append(trial, input) {
  const { artifact, ...row } = input;
  const next = describeTrial(trial).next;
  check(next, 'TRIAL_CLOSED');
  check(row.case === next.case && row.arm === next.arm, 'OUT_OF_ORDER');
  // All callers, including runner integrations, must present the actual
  // file. A caller-supplied digest cannot stand in for a verification.
  check(!Object.hasOwn(row, 'actual') && (row.outcome !== 'accepted' || artifact), 'INVALID_RUN');
  row.actual = !artifact ? null : trial.signer ? attest(trial, row, artifact) : hashFile(artifact);
  check(validRun(trial, row, trial.runs.length), 'INVALID_RUN');
  trial.runs.push(row);
}

function decide(trial, decision, at, followups) {
  if (decision === 'rollback') {
    check(!followups && describeTrial(trial).verdict === 'rollback', 'INVALID_DECISION');
    trial.decision = 'rollback';
    trial.restored = at;
    return;
  }
  check(!trial.decision && ['keep', 'reject'].includes(decision), 'INVALID_DECISION');
  if (decision === 'keep') {
    check(compare(trial, 'candidate').verdict === 'review', 'REVIEW_BLOCKED');
    check(validFollowups(trial, followups), 'NEED_FOLLOWUPS');
    trial.followups = followups;
  } else check(!followups, 'INVALID_ARGUMENTS');
  trial.decision = decision;
  trial.decided = at;
}

module.exports = { METRICS, FOCUS, append, decide, describeTrial, hashFile, loadPlan, loadRuns, validTrial };
