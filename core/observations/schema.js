'use strict';

const { SOURCES } = require('./sources');

const MAX_RUNS = 20;
const RESULTS = new Set([
  'success', 'failure', 'cancelled', 'pending', 'timed_out', 'skipped',
  'neutral', 'stale', 'action_required', 'startup_failure',
]);
const PROBLEMS = new Set(['invalid_data', 'truncated', 'rate_limit', 'timeout', 'http', 'unavailable']);
const isSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const positive = n => Number.isSafeInteger(n) && n > 0;
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === (s.includes('.') ? s : s.replace('Z', '.000Z'));
const isResult = v => RESULTS.has(v);
const needsJobs = r => r.attempts > 1 || r.result !== 'success';

// Closed shape for inert JSON snapshots. Reports are always recomputed. No URLs,
// labels, raw descriptions, job names or exception messages survive intake.
function exact(obj, fields) {
  return obj !== null && typeof obj === 'object' && Object.getPrototypeOf(obj) === Object.prototype &&
    Object.keys(obj).length === fields.length && fields.every(k => Object.hasOwn(obj, k));
}
function validRun(r, seen) {
  if (!exact(r, ['id', 'sha', 'at', 'pr', 'attempts', 'result', 'jobs', 'reason']) ||
      !positive(r.id) || !isSha(r.sha) || !isDate(r.at) || (r.pr !== null && !positive(r.pr)) ||
      !positive(r.attempts) || r.attempts > 10000 || !isResult(r.result)) return false;
  if (!needsJobs(r)) return r.jobs === null && r.reason === null;
  if (r.jobs === null) return PROBLEMS.has(r.reason);
  if (r.reason !== null || !Array.isArray(r.jobs) || !r.jobs.length || r.jobs.length > 100) return false;
  for (const job of r.jobs) {
    if (!exact(job, ['id', 'result']) || !positive(job.id) || !isResult(job.result) || seen.has(job.id)) return false;
    seen.add(job.id);
  }
  return true;
}
function validSource(row, source) {
  if (!exact(row, ['id', 'sha', 'previous_sha', 'baseline', 'committed_at', 'license', 'reason']) ||
      row.id !== source.id || !isSha(row.previous_sha) || typeof row.baseline !== 'boolean' ||
      (row.baseline && row.previous_sha !== source.pin)) return false;
  if (row.reason === null) return isSha(row.sha) && isDate(row.committed_at) && row.license === source.license;
  return (PROBLEMS.has(row.reason) || row.reason === 'license_review' || row.reason === 'missing_reference') &&
    row.sha === null && row.committed_at === null && row.license === null;
}
function validateSnapshot(snapshot) {
  if (!exact(snapshot, ['schema', 'demo', 'captured_at', 'ci', 'upstream']) ||
      snapshot.schema !== 1 || typeof snapshot.demo !== 'boolean' || !isDate(snapshot.captured_at)) return false;
  const { ci, upstream } = snapshot;
  if (!exact(ci, ['limit', 'runs', 'reason']) || !positive(ci.limit) || ci.limit > MAX_RUNS ||
      !Array.isArray(ci.runs) || ci.runs.length > ci.limit) return false;
  if (ci.runs.length ? ci.reason !== null : !(PROBLEMS.has(ci.reason) || ci.reason === 'no_runs')) return false;
  const seenRuns = new Set(), seenJobs = new Set();
  for (const r of ci.runs) {
    if (!validRun(r, seenJobs) || seenRuns.has(r.id)) return false;
    seenRuns.add(r.id);
  }
  return Array.isArray(upstream) && upstream.length === SOURCES.length &&
    SOURCES.every((source, i) => validSource(upstream[i], source));
}

module.exports = { MAX_RUNS, isSha, isDate, isResult, positive, needsJobs, validateSnapshot };
