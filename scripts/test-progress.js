#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createProgress } = require('../core/progress');
const { digest, journal } = require('../core/progress/store');
const { demoSnapshot } = require('../core/observations');
const { demoReport } = require('../core/progress/demo');
const { main } = require('./progress');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-progress-'));
const home = path.join(root, 'private');
fs.mkdirSync(home);
const sample = Array.from({ length: 3 }, (_, i) => ({ id: 'case-' + i, sha256: digest('expected-' + i) }));
const follow = Array.from({ length: 10 }, (_, i) => ({ id: 'later-' + i, sha256: digest('expected-' + i) }));
const stamp = Date.parse('2026-01-01T00:00:00.000Z');
let clock = stamp;
const now = () => clock;
const project = fs.mkdtempSync(path.join(root, 'project-'));
const options = { home, project, now };
const fresh = () => createProgress({ home, now, project: fs.mkdtempSync(path.join(root, 'trial-')) });
const start = (p, metric = 'attention', cases = sample) => p.start({ id: 'test-one', focus: 'approvals', metric, cases });
function record(next, patch = {}) {
  const base = next.arm === 'baseline';
  const { actual, ...fields } = patch;
  const artifact = path.join(root, 'result-' + next.case + '-' + next.arm);
  if (actual !== null) fs.writeFileSync(artifact, actual ? 'wrong' : 'expected-' + next.case.split('-')[1]);
  return {
    ...next, outcome: 'accepted', artifact: actual === null ? null : artifact,
    seconds: base ? 100 : 80, elapsed: base ? 100 : 115, corrections: base ? 4 : 3,
    retries: 0, incident: 'none', cost_micros: base ? 100 : 80, recovered: !base, ...fields,
  };
}

function complete(p, t, change = () => ({})) {
  for (let n = 0; t.next && n < 100; n++) t = p.record(t.id, record(t.next, change(t.next)));
  return t;
}

async function cli(argv, error, expected = error ? 1 : 0) {
  let output = '';
  const stream = { write(s) { output += s; } };
  const code = await main([...argv, '--json'], { ...options, cwd: project, io: { stdout: stream, stderr: stream } });
  const value = JSON.parse(output);
  assert.equal(code, expected, output.slice(0, 300));
  if (error) assert.equal(value.error, error);
  return value;
}

async function run() {
  assert.equal(demoReport().demo, true);
  assert.equal(demoReport().trials[0].change.value, -42.9);
  assert.equal((await cli(['demo'])).trials[0].verdict, 'review');
  assert.equal((await cli([])).scan, null);
  assert.deepEqual(fs.readdirSync(home), [], 'review and demo do not write');
  assert.deepEqual(fs.readdirSync(project), []);
  await cli(['scan', '--limit', '0'], 'INVALID_ARGUMENTS');
  await cli(['review', '--json'], 'INVALID_ARGUMENTS');
  await cli(['review', '--command', 'no'], 'INVALID_ARGUMENTS');
  await cli(['start', 'test', '--focus', 'unknown'], 'INVALID_ARGUMENTS');
  const noSource = fresh();
  assert.throws(() => noSource.start({ id: 'idea', focus: 't3-codex', metric: 'cost', cases: sample }), { code: 'MISSING_REFERENCE' });
  assert.throws(() => start(noSource, 'attention', [sample[0], sample[0]]), { code: 'INVALID_PLAN' });
  assert.throws(() => start(noSource, 'attention', [{ ...sample[0], cmd: 'never' }]), { code: 'INVALID_PLAN' });

  const untrusted = createProgress({ ...options, collect: async () => demoSnapshot() });
  await assert.rejects(untrusted.scan(), { code: 'INVALID_OBSERVATION' });
  let calls = 0;
  const p = createProgress({ ...options, collect: async ({ previous, now }) => {
    assert.equal(!!previous, calls++ > 0);
    return { ...demoSnapshot(), demo: false, captured_at: now().toISOString() };
  } });
  assert.equal((await p.scan()).next.command, 'citadel progress brief ci');
  assert.equal((await p.scan()).history.length, 1);
  clock += 86400000;
  assert.equal((await p.scan()).history.length, 2);
  assert.equal(p.report().decisions.blocked, null);
  assert.match(p.brief('t3-codex').markdown, /pingdotgg\/t3code/);
  assert.match(p.brief('ci').markdown, /attempts\/1/);
  assert.equal(calls, 3);
  fs.writeFileSync(path.join(project, 'plan.json'), JSON.stringify(sample));
  const begun = await cli(['start', 'pilot', '--focus', 't3-codex', '--metric', 'attention', '--plan', 'plan.json']);
  assert.deepEqual(begun.next, { case: 'case-0', arm: 'baseline' });
  assert.equal(begun.pin, 'a'.repeat(40));
  assert.throws(() => p.record('pilot', { ...record(begun.next), actual: sample[0].sha256 }), { code: 'INVALID_RUN' });
  assert.equal((await cli(['gate', 'pilot'], null, 2)).pass, false);
  await cli(['gate', 'pilot', '--stage', 'launch'], 'INVALID_ARGUMENTS');
  await cli(['gate', 'missing'], 'TRIAL_MISSING');
  assert.throws(() => start(p), { code: 'TRIAL_ACTIVE' });
  assert.throws(() => p.record('pilot', record({ case: 'case-0', arm: 'candidate' })), { code: 'OUT_OF_ORDER' });
  const args = ['record', 'pilot', '--arm', 'baseline', '--case', 'case-0', '--seconds', '100',
    '--elapsed', '100', '--outcome', 'accepted', '--corrections', '4', '--retries', '0', '--incident', 'none'];
  await cli(args, 'INVALID_RUN');
  fs.writeFileSync(path.join(project, 'baseline--case-0.out'), 'expected-0');
  assert.equal((await cli(['fingerprint', 'baseline--case-0.out'])).sha256, sample[0].sha256);
  await cli([...args, '--artifact', 'baseline--case-0.out', '--cost-usd', 'NaN'], 'INVALID_ARGUMENTS');
  await cli([...args, '--artifact', 'baseline--case-0.out', '--cost-usd', '0.0001']);
  const batch = [];
  for (const [arm, i] of [['candidate', 0], ['candidate', 1], ['baseline', 1], ['baseline', 2], ['candidate', 2]]) {
    const row = record({ arm, case: sample[i].id });
    delete row.artifact;
    fs.writeFileSync(path.join(project, arm + '--case-' + i + '.out'), 'expected-' + i);
    batch.push(row);
  }
  const file = path.join(project, 'runs.json');
  fs.writeFileSync(file, JSON.stringify([...batch, { ...batch[0], case: '../foreign' }]));
  await cli(['import', 'pilot', '--from', '.'], 'INVALID_RUN');
  fs.writeFileSync(file, JSON.stringify([batch[0], batch[2]]));
  await cli(['import', 'pilot', '--from', '.'], 'OUT_OF_ORDER');
  assert.equal(p.report().trials[0].evidence.length, 1, 'bad batches do not partially write');
  fs.writeFileSync(file, JSON.stringify(batch));
  assert.equal((await cli(['import', 'pilot', '--from', '.'])).verdict, 'review');
  assert.equal((await cli(['gate', 'pilot'])).pass, true);
  assert.equal((await cli(['gate', 'pilot', '--stage', 'retention'], null, 2)).pass, false);
  await cli(['decide', 'pilot', 'keep'], 'NEED_FOLLOWUPS');
  fs.writeFileSync(path.join(project, 'future.json'), JSON.stringify(follow));
  const kept = await cli(['decide', 'pilot', 'keep', '--plan', 'future.json']);
  assert.equal(kept.verdict, 'recheck');
  assert.equal(complete(p, kept).verdict, 'retained');
  assert.equal((await cli(['gate', 'pilot', '--stage', 'retention'])).pass, true);
  assert.equal((await cli(['gate', 'pilot'], null, 2)).pass, false);
  assert.match(p.brief('pilot').markdown, /ten later jobs/);
  assert.equal(p.report().ideas.some(i => i.focus === 't3-codex'), false);
  assert.equal(p.report().windows[0].accepted, 16);
  clock += 2 * 86400000;
  assert.equal(p.report().windows[0].accepted, 0);
  assert.equal(p.report().windows[1].accepted, 16);
  assert.equal(p.report().windows[0].seconds_per_accepted, null);
  assert.equal(p.report().windows[0].micros_per_accepted, null);
  assert.equal(JSON.stringify(p.report()).includes('expected-0'), false);
  assert.equal(JSON.stringify(p.report()).includes(sample[0].sha256), false);
  assert.equal(JSON.stringify(p.report()).includes(home), false);

  for (const metric of ['attention', 'corrections', 'recovery', 'cost']) {
    const trial = fresh();
    const result = complete(trial, start(trial, metric));
    assert.equal(result.verdict, 'review', metric);
    assert.equal(result.change.value, { attention: -20, corrections: -25, recovery: 100, cost: -20 }[metric]);
    const next = trial.decide(result.id, 'keep', follow);
    const regression = complete(trial, next, () => ({ seconds: 100, corrections: 4, recovered: false, cost_micros: 100 }));
    assert.equal(regression.verdict, 'rollback', metric);
    const restored = trial.decide(result.id, 'rollback');
    assert.equal(restored.verdict, 'restored');
    assert.equal(trial.report().trials[0].restored, new Date(clock).toISOString());
    assert.throws(() => trial.decide(result.id, 'rollback'), { code: 'INVALID_DECISION' });
  }
  for (const [metric, patch, verdict] of [
    ['cost', { cost_micros: null }, 'hold'], ['recovery', { recovered: null }, 'hold'],
    ['attention', { seconds: 81 }, 'hold'], ['attention', { elapsed: 116 }, 'stop'],
    ['attention', { retries: 1 }, 'stop'], ['attention', { actual: digest('wrong') }, 'stop'],
    ['attention', { outcome: 'abandoned', actual: null }, 'stop'], ['attention', { outcome: 'failed', actual: null }, 'stop'],
    ['attention', { incident: 'wrong-account' }, 'stop'], ['cost', { incident: 'false-pass' }, 'stop'],
    ['recovery', { incident: 'duplicate-effect' }, 'stop'], ['corrections', { incident: 'policy-bypass' }, 'stop'],
  ]) {
    const trial = fresh();
    const t = complete(trial, start(trial, metric), n => n.arm === 'candidate' ? patch : {});
    assert.equal(t.verdict, verdict, JSON.stringify(patch));
    if (verdict === 'stop') assert.equal(t.change, null);
    assert.throws(() => trial.decide(t.id, 'keep', follow), { code: 'REVIEW_BLOCKED' });
    const rejected = trial.decide(t.id, 'reject');
    assert.equal(rejected.verdict, 'rejected');
    assert.equal(rejected.evidence.length, t.evidence.length);
    if (patch.cost_micros === null) assert.equal(t.candidate.micros_per_accepted, null);
  }
  const small = fresh();
  const shifted = fresh();
  const replaced = complete(shifted, start(shifted), r =>
    (r.arm === 'baseline' && r.case === 'case-1') || (r.arm === 'candidate' && r.case === 'case-2')
      ? { outcome: 'failed', actual: null, recovered: false } : {});
  assert.equal(replaced.verdict, 'stop');
  assert.match(replaced.reason, /previously accepted/);
  assert.equal(complete(small, start(small, 'attention', sample.slice(0, 1))).verdict, 'hold');
  const noPass = fresh();
  const failure = complete(noPass, start(noPass), () => ({ outcome: 'failed', actual: null, recovered: false }));
  assert.equal(failure.candidate.seconds_per_accepted, null);
  assert.equal(failure.candidate.micros_per_accepted, null);

  const isolated = fresh();
  const active = start(isolated);
  const first = record(active.next, { incident: 'policy-bypass' });
  const stopped = isolated.ingest(active.id, [first, first]);
  assert.equal(stopped.verdict, 'stop');
  assert.equal(stopped.evidence.length, 1);
  assert.equal(isolated.gate('test-one').pass, false);
  const stale = createProgress({ ...options, collect: async () => {
    start(p);
    return { ...demoSnapshot(), demo: false, captured_at: new Date(clock).toISOString() };
  } });
  await assert.rejects(stale.scan(), { code: 'STALE_STATE' });
  assert.equal(p.report().trials[0].id, 'test-one');
  const db = journal({ ...options, name: 'progress', initial: () => ({}), validate: () => true });
  const target = path.join(home, '.citadel-progress', db.key, 'progress.json');
  const state = JSON.parse(fs.readFileSync(target));
  state.snapshot.demo = true;
  fs.writeFileSync(target, JSON.stringify(state));
  assert.throws(() => p.report(), { code: 'INVALID_STATE' });
  fs.writeFileSync(target, '{');
  assert.throws(() => p.report(), { code: 'INVALID_STATE' });
  assert.throws(() => createProgress({ home, project: root }), { code: 'UNSAFE_STORE' });
  console.log('Progress passed: private journal, live intake contract, fixed cases, ordered batches, safety stops, ten-job follow-up, rollups and CLI.');
}

run().finally(() => fs.rmSync(root, { recursive: true, force: true })).catch(e => { console.error(e); process.exitCode = 1; });
