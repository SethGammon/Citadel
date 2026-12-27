'use strict';

const { SOURCES } = require('./sources');
const { MAX_RUNS, isSha, isDate, isResult, positive, needsJobs, validateSnapshot } = require('./schema');

const CITADEL = 'SethGammon/Citadel';
const MAX_BYTES = 3 * 1024 * 1024;
const actions = 'repos/' + CITADEL + '/actions/';
const fail = reason => { throw new ObservationError(reason); };
class ObservationError extends Error {}
function problem(error) {
  if (error instanceof ObservationError) return error.message;
  return error?.name === 'TimeoutError' ? 'timeout' : 'unavailable';
}
function requireFact(condition) {
  if (!condition) fail('invalid_data');
}

// Only this module constructs the GET routes. No URL, headers, environment,
// retry policy or host selection comes from a project, snapshot or response.
async function get(route) {
  const response = await fetch('https://api.github.com/' + route, {
    method: 'GET', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(10000),
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'citadel-development-review' },
  });
  if (!response.ok) {
    const limited = response.status === 429 || (response.status === 403 &&
      (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')));
    await response.body?.cancel();
    fail(limited ? 'rate_limit' : 'http');
  }
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.byteLength;
    if (size > MAX_BYTES) fail('truncated');
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); }
  catch { fail('invalid_data'); }
}

function reader(read) {
  let stop;
  return async route => {
    if (stop) fail(stop);
    try { return await read(route); }
    catch (error) {
      const reason = problem(error);
      // No retries or attempts to work around an unavailable API.
      if (['rate_limit', 'timeout', 'unavailable'].includes(reason)) stop = reason;
      fail(reason);
    }
  };
}

function resultOf(row) {
  if (row.status === 'completed') {
    requireFact(isResult(row.conclusion) && row.conclusion !== 'pending');
    return row.conclusion;
  }
  requireFact(['queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(row.status) &&
    row.conclusion === null);
  return 'pending';
}

function normalizeRun(r) {
  requireFact(positive(r.id) && positive(r.run_attempt) && r.run_attempt <= 10000 &&
    r.name === 'Tests' && r.path === '.github/workflows/tests.yml' && r.event === 'push' &&
    r.head_branch === 'main' && isSha(r.head_sha) && isDate(r.created_at) &&
    r.repository?.id === 1186905400 && r.repository.full_name === CITADEL &&
    r.head_repository?.id === r.repository.id && r.head_repository.full_name === CITADEL &&
    r.html_url === 'https://github.com/' + CITADEL + '/actions/runs/' + r.id);
  const title = typeof r.head_commit?.message === 'string' ? r.head_commit.message.slice(0, 512).split('\n')[0] : '';
  const hint = title.match(/^Merge pull request #(\d+)\b|\(#(\d+)\)$/);
  const number = hint ? Number(hint[1] || hint[2]) : null;
  return { id: r.id, sha: r.head_sha, at: r.created_at, pr: positive(number) ? number : null,
    attempts: r.run_attempt, result: resultOf(r), jobs: null, reason: null };
}

function normalizeJobs(data, run, seen) {
  requireFact(Array.isArray(data.jobs) && positive(data.total_count));
  if (data.jobs.length !== data.total_count || data.jobs.length > 100) fail('truncated');
  const ids = new Set();
  const jobs = data.jobs.map(j => {
    requireFact(positive(j.id) && !ids.has(j.id) && !seen.has(j.id) && j.run_id === run.id &&
      j.run_attempt === 1 && j.head_sha === run.sha && j.head_branch === 'main' && j.workflow_name === 'Tests' &&
      j.html_url === 'https://github.com/' + CITADEL + '/actions/runs/' + run.id + '/job/' + j.id);
    ids.add(j.id);
    return { id: j.id, result: resultOf(j) };
  });
  for (const id of ids) seen.add(id);
  return jobs;
}

async function readCi(read, limit) {
  try {
    const response = await read(actions + 'workflows/tests.yml/runs?event=push&branch=main&per_page=' + limit);
    requireFact(Array.isArray(response.workflow_runs) && Number.isSafeInteger(response.total_count) && response.total_count >= 0);
    const rows = response.workflow_runs;
    if (rows.length !== Math.min(response.total_count, limit)) fail('truncated');
    if (!rows.length) fail('no_runs');
    const runs = rows.map(normalizeRun);
    requireFact(new Set(runs.map(r => r.id)).size === runs.length);
    const seen = new Set();
    for (const run of runs.filter(needsJobs)) {
      try {
        const data = await read(actions + 'runs/' + run.id + '/attempts/1/jobs?per_page=100');
        run.jobs = normalizeJobs(data, run, seen);
      } catch (error) { run.reason = problem(error); }
    }
    return { limit, runs, reason: null };
  } catch (error) { return { limit, runs: [], reason: problem(error) }; }
}

async function readSources(read, previous) {
  const repos = new Map(), observations = [];
  for (const source of SOURCES) {
    const prior = previous?.upstream.find(item => item.id === source.id);
    const previous_sha = prior?.sha ?? prior?.previous_sha ?? source.pin;
    const baseline = !prior || (!prior.sha && prior.baseline);
    const row = { id: source.id, sha: null, previous_sha, baseline, committed_at: null, license: null, reason: null };
    try {
      const base = 'repos/' + source.repo;
      if (!repos.has(source.repo)) repos.set(source.repo, read(base));
      const repo = await repos.get(source.repo);
      requireFact(repo.id === source.repository_id && repo.full_name === source.repo && repo.private === false);
      if (repo.license?.spdx_id !== source.license) fail('license_review');
      // The path-filtered list returns commit metadata, never a diff or blob.
      const list = await read(base + '/commits?path=' + encodeURIComponent(source.path) + '&per_page=1');
      requireFact(Array.isArray(list) && list.length <= 1);
      if (!list.length) fail('missing_reference');
      const [commit] = list;
      requireFact(isSha(commit.sha) && isDate(commit.commit?.committer?.date) &&
        commit.html_url === 'https://github.com/' + source.repo + '/commit/' + commit.sha);
      Object.assign(row, { sha: commit.sha, committed_at: commit.commit.committer.date, license: source.license });
    } catch (error) { row.reason = problem(error); }
    observations.push(row);
  }
  return observations;
}

async function collect({ previous = null, limit = MAX_RUNS, now = () => new Date(), read = get } = {}) {
  if (!positive(limit) || limit > MAX_RUNS) throw new RangeError('Use a run limit between 1 and 20.');
  if (previous !== null && (!validateSnapshot(previous) || previous.demo)) throw new TypeError('Invalid prior observation snapshot.');
  if (typeof read !== 'function') throw new TypeError('Expected a metadata reader.');
  const request = reader(read);
  const ci = await readCi(request, limit);
  const upstream = await readSources(request, previous);
  const snapshot = { schema: 1, demo: false, captured_at: now().toISOString(), ci, upstream };
  if (!validateSnapshot(snapshot)) throw new TypeError('Observation snapshot is invalid.');
  return snapshot;
}

module.exports = { CITADEL, collect };
