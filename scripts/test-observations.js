#!/usr/bin/env node
'use strict';

// All reads are local fixtures. These cases must run without a token or a network.
const assert = require('node:assert/strict');
const { SOURCES, collect, validateSnapshot, summarize, demoSnapshot } = require('../core/observations');

const repo = 'SethGammon/Citadel';
const when = '2026-04-18T07:30:00Z';
const now = () => new Date(when);
const malicious = '</script>do-not-copy https://other.invalid/redirect';
const github = 'https://github.com/';
const firstRoute = 'repos/' + repo + '/actions/workflows/tests.yml/runs?event=push&branch=main&per_page=20';
const changed = 'd'.repeat(40);

function run(id, conclusion, attempt) {
  return {
    id, run_attempt: attempt, created_at: when, name: 'Tests', head_branch: 'main', event: 'push',
    path: '.github/workflows/tests.yml', head_sha: String(id).repeat(40),
    repository: { id: 1186905400, full_name: repo }, head_repository: { id: 1186905400, full_name: repo },
    head_commit: { message: 'Merge pull request #12 from ' + malicious }, actor: {login:malicious},
    html_url: github + repo + '/actions/runs/' + id, status: conclusion ? 'completed' : 'in_progress', conclusion,
  };
}
function job(r, conclusion) {
  return {
    id: r.id * 10, run_attempt: 1, run_id: r.id, head_sha: r.head_sha, workflow_name: 'Tests',
    head_branch: 'main', name: malicious, steps: [{name:malicious}], status: 'completed', conclusion,
    html_url: r.html_url + '/job/' + (r.id * 10),
  };
}

function fixtures() {
  const runs = [run(1, 'success', 1), run(2, 'success', 2), run(3, 'failure', 1)];
  const jobRoute = id => 'repos/' + repo + '/actions/runs/' + id + '/attempts/1/jobs?per_page=100';
  const data = new Map([
    [firstRoute, { total_count: runs.length, workflow_runs: runs }],
    [jobRoute(2), { total_count: 1, jobs: [job(runs[1], 'failure')] }],
    [jobRoute(3), { total_count: 1, jobs: [job(runs[2], 'cancelled')] }],
  ]);
  for (const source of SOURCES) {
    const path = 'repos/' + source.repo;
    data.set(path, { id: source.repository_id, full_name: source.repo, private: false, license: { spdx_id: source.license } });
    data.set(path + '/commits?path=' + encodeURIComponent(source.path) + '&per_page=1', [{
      sha: source.pin, html_url: github + source.repo + '/commit/' + source.pin,
      commit: { committer: { date: when }, message: malicious },
    }]);
  }
  const seen = [];
  const read = async route => {
    seen.push(route);
    assert(data.has(route), 'Unexpected request');
    return data.get(route);
  };
  return { runs, data, read, seen, firstJobs: data.get(jobRoute(2)),
    reference: data.get('repos/pingdotgg/t3code/commits?path=docs%2Fuser%2Fproviders-codex.md&per_page=1') };
}

async function history() {
  const f = fixtures();
  const base = await collect({read:f.read, now});
  assert(validateSnapshot(base));
  const report = summarize(JSON.parse(JSON.stringify(base)));
  assert.equal(report.status, 'complete');
  assert.equal(report.captured_at, now().toISOString());
  assert.deepEqual([report.ci.count, report.ci.first, report.ci.retried, report.ci.failed, report.ci.unknown, report.ci.extra],
    [3, 1, 1, 1, 0, 1]);
  assert.equal(report.ci.cases[0].initial, '1 failed job');
  assert.equal(report.ci.cases[0].pr, 12);
  assert.equal(report.ci.cases[0].url, github + repo + '/actions/runs/2/attempts/1');
  assert.equal(report.ci.cases[0].final_url, github + repo + '/actions/runs/2/attempts/2');
  assert.equal(report.ci.cases[1].initial, '1 cancelled');
  assert.deepEqual(report.ci.cases[1].jobs, [{id:30,result:'cancelled',url:github+repo+'/actions/runs/3/job/30'}]);
  assert.equal(f.seen.length, 12);
  assert.deepEqual(f.seen.sort(), [...f.data.keys()].sort());
  assert(!JSON.stringify([base, report]).includes('do-not-copy'));
  assert(report.upstream.length === 5 && report.upstream.every(s => s.status === 'baseline' && s.url.endsWith(s.sha)));
  const previous = await collect({previous:base, read:f.read, now});
  assert(summarize(previous).upstream.every(s => s.status === 'unchanged' && s.compare_url === null));
  f.reference[0].sha = changed;
  f.reference[0].html_url = github + 'pingdotgg/t3code/commit/' + changed;
  const modified = await collect({previous, read:f.read, now});
  const update = summarize(modified).upstream[0];
  assert.equal(update.status, 'changed');
  assert.equal(update.compare_url, github + 'pingdotgg/t3code/compare/' + SOURCES[0].pin + '...' + changed);
  assert.equal(update.committed_at, when);
  assert.equal(update.license, 'MIT');
  const unknown = await collect({ previous:modified, now, read:async()=>{throw new Error(malicious);} });
  assert.equal(summarize(unknown).status, 'unavailable');
  assert.equal(unknown.upstream[0].previous_sha, changed);
  assert(!JSON.stringify(unknown).includes('do-not-copy'));
  assert.equal(summarize(await collect({previous:unknown, now, read:f.read})).upstream[0].status, 'unchanged');
}

async function failures() {
  for (const invalidate of [
    f => {f.firstJobs.total_count = 101;},
    f => {f.firstJobs.jobs[0].run_id = 3;},
    f => {f.firstJobs.jobs[0].run_attempt = 2;},
    f => {f.firstJobs.jobs[0].head_sha = changed;},
    f => {f.firstJobs.jobs[0].html_url = malicious;},
    f => {f.firstJobs.jobs[0].conclusion = malicious;},
    f => {f.firstJobs.jobs.push(f.firstJobs.jobs[0]); f.firstJobs.total_count = 2;},
  ]) {
    const f = fixtures();
    invalidate(f);
    const r = summarize(await collect({read:f.read, now}));
    assert.equal(r.status, 'partial');
    assert.equal(r.ci.cases[0].initial, 'First attempt unavailable');
    assert.equal(r.ci.cases[0].jobs.length, 0);
    assert.equal(r.ci.retried, 1);
  }
  for (const invalidate of [
    f => {f.runs[1].repository.full_name = 'owner/other';},
    f => {f.runs[0].head_branch = 'other';},
    f => {f.runs[0].run_attempt = -1;},
    f => {f.runs[0].id = malicious;},
    f => {f.runs[0].name = 'Another workflow';},
    f => {f.runs[0].html_url = malicious;},
    f => {f.runs[0].created_at = '2026-02-30T10:00:00Z';},
    f => {f.runs[1] = f.runs[0];},
    f => {f.data.get(firstRoute).total_count = 4;},
    f => {f.data.get(firstRoute).total_count = 0; f.runs.length = 0;},
  ]) {
    const f = fixtures();
    invalidate(f);
    const r = summarize(await collect({read:f.read, now}));
    assert.equal(r.status, 'partial');
    assert.equal(r.ci.status, 'unavailable');
    assert.equal(r.ci.count, 0);
    assert(!f.seen.some(path => path.includes('/jobs')));
  }
  const f = fixtures();
  f.runs[2] = run(3, null, 1);
  f.data.get('repos/cli/cli').license.spdx_id = 'NOASSERTION';
  f.reference.length = 0;
  f.data.get('repos/openai/symphony').id++;
  const r = summarize(await collect({read:f.read, now}));
  assert.equal(r.ci.unknown, 1);
  assert.equal(r.ci.failed, 0);
  assert.equal(r.upstream[0].reason, 'missing_reference');
  assert.equal(r.upstream[2].status, 'unknown');
  assert.equal(r.upstream[4].reason, 'license_review');
  assert.equal(r.upstream[4].url, null);
  assert.equal(r.upstream[4].compare_url, null);
  assert.equal(r.upstream[4].license, null);
}

async function replay() {
  const d = demoSnapshot();
  assert(validateSnapshot(d));
  assert.deepEqual(d, demoSnapshot());
  const report = summarize(d);
  assert(report.demo && report.upstream.some(u => u.status === 'changed'));
  assert(!JSON.stringify(report).includes('https://'));
  for (const corrupt of [
    x=>{x.url=malicious;},
    x=>{x.upstream[0].repo=malicious;},
    x=>{x.upstream[1].sha=malicious;},
    x=>{x.upstream[1].previous_sha=malicious;},
    x=>{x.upstream[1].committed_at=malicious;},
    x=>{x.upstream[1].license=malicious;},
    x=>{x.upstream.reverse();},
    x=>{x.ci.runs[1].jobs[0].name=malicious;},
    x=>{x.ci.runs[1].jobs[0].id=malicious;},
    x=>{x.ci.runs[1].reason=malicious;},
    x=>{x.ci.runs[0].result='bad';},
    x=>{x.ci.runs[0].pr=malicious;},
    x=>{x.ci.runs[0].attempts=0;},
    x=>{x.ci.runs[1].jobs.length=101;},
    x=>{x.ci.runs[0]=x.ci.runs[1];},
    x=>{x.ci.limit=21;},
    x=>{x.ci.runs[0].sha+=' ';},
    x=>{x.ci.runs[1].jobs[0].id=x.ci.runs[3].jobs[0].id;},
  ]) {
    const invalid = demoSnapshot();
    corrupt(invalid);
    assert.equal(validateSnapshot(invalid),false);
    assert.throws(()=>summarize(invalid), /Invalid observation/);
  }
  const f = fixtures();
  for (const limit of [0, 21, 1.2, '10']) await assert.rejects(collect({read:f.read,limit}),RangeError);
  await assert.rejects(collect({read:f.read,previous:d}),TypeError);
  assert.equal(f.seen.length,0);
}

async function networkContract() {
  const original = global.fetch;
  const f = fixtures();
  try {
    let count = 0;
    global.fetch = async (url, options) => {
      count++;
      assert(url.startsWith('https://api.github.com/repos/'));
      assert.equal(options.method,'GET');
      assert.equal(options.redirect,'error');
      assert.equal(options.credentials,'omit');
      assert.deepEqual(Object.keys(options.headers).sort(),['Accept','User-Agent']);
      assert(options.signal instanceof AbortSignal);
      return Response.json(await f.read(url.slice('https://api.github.com/'.length)));
    };
    assert.equal(summarize(await collect({now})).status,'complete');
    assert.equal(count,12);
    count = 0;
    global.fetch = async ()=>{count++; return new Response(malicious,{status:429});};
    const report = summarize(await collect({now}));
    assert.equal(report.status,'unavailable');
    assert.equal(report.ci.reason,'rate_limit');
    assert(report.upstream.every(s=>s.status==='unknown' && s.reason==='rate_limit'));
    assert.equal(count,1);
    global.fetch = async ()=>new Response(null,{status:403,headers:{'x-ratelimit-remaining':'0'}});
    assert.equal((await collect({now})).ci.reason,'rate_limit');
    global.fetch = async ()=>new Response(null,{status:403});
    assert.equal((await collect({now})).ci.reason,'http');
    global.fetch = async ()=>{throw new DOMException(malicious,'TimeoutError');};
    assert.equal((await collect({now})).ci.reason,'timeout');
    global.fetch = async ()=>new Response(malicious);
    assert.equal((await collect({now})).ci.reason,'invalid_data');
    global.fetch = async ()=>new Response('x'.repeat(3 * 1024 * 1024 + 1));
    assert.equal((await collect({now})).ci.reason,'truncated');
  } finally { global.fetch = original; }
}

(async () => {
  await history();
  await failures();
  await replay();
  await networkContract();
  console.log('Development observations passed: scoped GitHub reads, first attempts, pins, partial results, bounded intake and offline replay.');
})().catch(error=>{console.error(error);process.exitCode=1;});
