#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { createAccounts } = require('../core/accounts/service');
const { createWork } = require('../core/progress/work');
const { workspace } = require('../core/progress/workspace');
const { digest } = require('../core/progress/store');
const { main } = require('./work');
const { main: accountsMain } = require('./accounts');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-work-'));
const home = fs.mkdtempSync(path.join(root, 'home-'));
const project = fs.mkdtempSync(path.join(root, 'checkout-'));
const git = (...args) => execFileSync('git', args, { cwd: project, encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
const file = path.join(project, 'visible-work.txt');
const evidence = path.join(root, 'evidence.txt');
let time = Date.parse('2026-01-01T00:00:00.000Z');
const now = () => time;
const overrides = new Map();
const interactions = [];
let probes = 0, onProbe = null, onLaunch = null;
const api = createAccounts({
  home, terminal: () => true,
  native: {
    async probe(e, dir, cwd, limits) {
      probes++;
      if (onProbe) onProbe(e);
      return overrides.get(e.alias) || { status: 'observed', fingerprint: digest('private-identity-' + e.alias),
        limits: limits && e.provider === 'codex' ? { used_percent: 41, window_minutes: 300, resets_at: null } : null };
    },
    async interact(action, entry, dir, cwd) {
      interactions.push([action, entry.alias, cwd]);
      if (onLaunch) await onLaunch();
    },
  },
});
const opts = { project, home, api, now };
const service = createWork(opts);
const call = (action, extra) => service.run(action, { id: 'review', ...extra });

async function cli(argv, error) {
  let output = '';
  const stream = { write(s) { output += s; } };
  const code = await main([...argv, '--json'], { ...opts, cwd: project, io: { stdout: stream, stderr: stream } });
  assert.equal(code, error ? 1 : 0, output);
  const result = JSON.parse(output);
  if (error) assert.equal(result.error, error);
  return result;
}

async function run() {
  const privateHome = fs.realpathSync(home);
  const checkout = fs.realpathSync(project);
  const physical = fs.realpathSync.native(project);
  assert.deepEqual((await cli([])).jobs, []);
  assert.equal((await cli(['demo'])).demo, true);
  assert.equal(probes, 0);
  assert.deepEqual(fs.readdirSync(privateHome), []);
  await cli(['resume', 'review', '--launch'], 'INVALID_ARGUMENTS');
  await cli(['resume', 'review', '--cmd', 'run'], 'INVALID_ARGUMENTS');
  assert.throws(() => workspace(checkout), { code: 'GIT_UNAVAILABLE' });
  git('init', '--quiet');
  fs.writeFileSync(file, 'initial\n');
  git('add', '--', 'visible-work.txt');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgSign=false',
    '-c', 'core.hooksPath=' + path.join(root, 'unused'), 'commit', '--quiet', '-m', 'fixture');
  const original = workspace(checkout);
  // Hosted Windows sets TEMP to a short path. Exercise both spellings,
  // including identity selection, journal lookup, and the subdirectory guard.
  assert.deepEqual(workspace(physical), original);
  assert.equal(original.changed, 0);
  const sub = path.join(project, 'subproject');
  fs.mkdirSync(sub);
  assert.throws(() => workspace(sub), { code: 'GIT_ROOT_REQUIRED' });
  const initial = { provider: 'codex', github: true, next: 'implement' };
  await assert.rejects(call('start', initial), { code: 'SELECT_PROFILE' });
  for (const [provider, alias] of [['codex', 'studio'], ['codex', 'personal'], ['claude', 'qa'],
    ['github', 'maintainer'], ['github', 'other']]) {
    api.add(project, provider, alias);
    await api.bind(project, provider, alias);
  }
  const select = (provider, alias) => api.select(project, provider, alias);
  let prompt = '';
  const io = { stdout: { write(s) { prompt += s; } }, stderr: { write(s) { prompt += s; } } };
  const pick = answer => accountsMain(['pick', 'codex'], { cwd: project, accounts: api, io, ask: async () => answer });
  assert.equal(await pick(''), 0);
  assert.equal(api.listAccounts(project).some(p => p.selected), false);
  assert.equal(await pick('1'), 0);
  assert.match(prompt, /studio/);
  assert.equal(await pick('0'), 1);
  const ready = await api.selectedAccount(project, 'codex');
  assert.equal(ready.alias, 'studio');
  await assert.rejects(select('codex', 'not-enrolled'), { code: 'ACCOUNT_NOT_FOUND' });
  await assert.rejects(call('start', initial), { code: 'GITHUB_UNVERIFIED' });
  await select('github', 'maintainer');
  await select('claude', 'qa');
  const before = probes;
  const list = await cli([]);
  assert.equal(probes, before);
  assert.equal(list.profiles.length, 3);
  assert.equal(list.selections.every(s => s.status === 'unchecked'), true);
  const all = await cli(['check', '--all']);
  assert.equal(all.profiles.length, 5);
  assert.equal(all.selections.length, 3);
  assert.equal(all.selections.find(s => s.provider === 'codex').limits.used_percent, 41);
  assert.doesNotMatch(JSON.stringify(all), /acct_|private-identity|fingerprint|instances/);
  time += 900000;
  assert.equal(service.summary().profiles.length, 3);
  assert.equal(service.summary().selections.every(s => s.limits === null && s.status === 'unchecked'), true);
  await cli(['check', '--all']);
  assert.equal((await cli(['check'])).profiles.length, 3);
  const saved = await cli(['start', 'review', '--provider', 'codex', '--github', '--next', 'implement']);
  assert.equal(saved.alias, 'studio');
  assert.equal(saved.github, 'maintainer');
  assert.equal(saved.head, original.head);
  assert.equal(api.listAccounts(physical).find(p => p.alias === 'studio').selected, true);
  assert.deepEqual(createWork({ ...opts, project: physical }).summary(), service.summary());
  await assert.rejects(call('start', initial), { code: 'DUPLICATE_ID' });
  assert.equal((await call('resume')).verified, true);
  assert.equal(interactions.length, 0);
  assert.equal((await call('resume', { launch: true })).launched, true);
  assert.deepEqual(interactions, [['launch', 'studio', physical]]);
  for (const status of ['unknown', 'signed-out', 'unavailable', 'unbound']) {
    overrides.set('studio', { status });
    await assert.rejects(call('resume', { launch: true }), { code: 'OWNER_UNVERIFIED' });
  }
  overrides.set('studio', { status: 'observed', fingerprint: digest('swapped') });
  await assert.rejects(call('resume'), { code: 'OWNER_UNVERIFIED' });
  overrides.clear();
  overrides.set('maintainer', { status: 'observed', fingerprint: digest('different-actor') });
  await assert.rejects(call('resume', { launch: true }), { code: 'GITHUB_UNVERIFIED' });
  overrides.clear();
  assert.equal(interactions.length, 1);
  await select('github', 'other');
  await assert.rejects(call('resume'), { code: 'ACCOUNT_CHANGED' });
  await assert.rejects(call('handoff', { to: 'claude' }), { code: 'ACTOR_CHANGE_REQUIRED' });
  const changeActor = await call('handoff', { to: 'claude', github: true });
  assert.equal(changeActor.preview, true);
  assert.equal(changeActor.destination.github, 'other');
  await select('github', 'maintainer');
  await assert.rejects(call('handoff', { to: 'claude', github: true, confirm: changeActor.confirm }), { code: 'STALE_PREVIEW' });
  await select('codex', 'personal');
  assert.equal(service.summary().jobs[0].aligned, false);
  await assert.rejects(call('save', { next: 'review' }), { code: 'ACCOUNT_CHANGED' });
  const preview = await call('handoff', { to: 'codex' });
  assert.equal(preview.from.alias, 'studio');
  assert.equal(preview.destination.alias, 'personal');
  assert.equal(service.summary().jobs[0].alias, 'studio');
  await assert.rejects(call('handoff', { to: 'codex', confirm: 'mistyped' }), { code: 'STALE_PREVIEW' });
  await call('check');
  await assert.rejects(call('handoff', { to: 'codex', confirm: preview.confirm }), { code: 'STALE_PREVIEW' });
  const handoff = await call('handoff', { to: 'codex' });
  const changed = await call('handoff', { to: 'codex', confirm: handoff.confirm });
  assert.equal(changed.destination.alias, 'personal');
  assert.equal(changed.destination.next, 'review');
  assert.equal(changed.destination.transfers, 1);
  await assert.rejects(call('handoff', { to: 'codex' }), { code: 'SAME_PROFILE' });
  const toClaude = await call('handoff', { to: 'claude' });
  await call('handoff', { to: 'claude', confirm: toClaude.confirm });
  assert.equal((await call('resume')).provider, 'claude');
  fs.writeFileSync(file, 'changed content\n');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });
  await assert.rejects(call('handoff', { to: 'codex' }), { code: 'WORKSPACE_CHANGED' });
  overrides.set('qa', { status: 'signed-out' });
  const rescue = await cli(['handoff', 'review', '--to', 'codex', '--review-changes']);
  assert.equal(rescue.changed, true);
  fs.writeFileSync(file, 'change while reviewing\n');
  await assert.rejects(call('handoff', { to: 'codex', reviewChanges: true, confirm: rescue.confirm }), { code: 'STALE_PREVIEW' });
  const note = (await cli(['brief', 'review'])).markdown;
  assert.match(note, /Checkpoint review/);
  assert.doesNotMatch(note, /personal|maintainer|visible-work|change while reviewing/);
  overrides.clear();
  const firstEdit = await call('save', { next: 'verify' });
  assert.equal(firstEdit.changed, 1);
  fs.writeFileSync(file, 'another content\n');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });
  await call('save', { next: 'review' });
  git('add', '--', 'visible-work.txt');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });
  await call('save', { next: 'review' });
  fs.writeFileSync(path.join(sub, 'untracked.txt'), 'something\n');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });
  await call('save', { next: 'review' });
  fs.writeFileSync(path.join(sub, 'untracked.txt'), 'different\n');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });
  await call('save', { next: 'verify' });
  git('switch', '-q', '-c', 'new-branch');
  await assert.rejects(call('resume'), { code: 'WORKSPACE_CHANGED' });

  // Simulate a lost response after exactly one write. Citadel can only
  // record the operator's independent read-back. It has no replay path.
  await call('save', { next: 'review', pending: true });
  assert.match((await call('brief')).markdown, /Never repeat/);
  const effects = [];
  const destination = () => { effects.push('applied'); throw new Error('lost reply'); };
  assert.throws(destination, /lost reply/);
  for (const [action, args] of [['resume', { launch: true }], ['save', { next: 'review' }],
    ['handoff', { to: 'codex' }], ['finish', {}]]) {
    await assert.rejects(call(action, args), { code: 'EFFECT_PENDING' });
  }
  await assert.rejects(call('reconcile', { resolution: 'applied' }), { code: 'NEED_EVIDENCE' });
  fs.writeFileSync(evidence, JSON.stringify(effects));
  const decision = await cli(['reconcile', 'review', '--resolution', 'applied', '--evidence', evidence]);
  assert.equal(decision.effect, 'applied');
  assert.equal(decision.next, 'review');
  await assert.rejects(call('reconcile', { resolution: 'absent', evidence }), { code: 'NEED_EVIDENCE' });
  assert.equal((await call('resume')).verified, true);
  assert.deepEqual(effects, ['applied']);

  onLaunch = async () => {
    await assert.rejects(call('resume', { launch: true }), { code: 'SESSION_BUSY' });
    await assert.rejects(call('handoff', { to: 'codex' }), { code: 'SESSION_BUSY' });
  };
  await call('resume', { launch: true });
  onLaunch = null;
  let ownerProbes = 0;
  onProbe = e => {
    if (e.provider === 'claude' && ++ownerProbes === 2) fs.writeFileSync(file, 'changed during launch\n');
  };
  await assert.rejects(call('resume', { launch: true }), { code: 'WORKSPACE_CHANGED' });
  onProbe = null;
  assert.equal(interactions.length, 2);
  await call('save', { next: 'finish' });
  assert.equal((await call('finish')).closed, true);
  await assert.rejects(call('resume'), { code: 'NO_ACTIVE_JOB' });
  const visible = JSON.stringify(service.summary());
  for (const forbidden of ['acct_', 'private-identity', 'fingerprint', 'visible-work', 'untracked.txt', 'evidence.txt']) {
    assert(!visible.includes(forbidden), forbidden);
  }
  assert.equal(fs.existsSync(path.join(project, '.citadel-progress')), false);
  console.log('Work passed: real Git changes, isolated profiles, cached checks, picker, actor drift, transfers, launch races and lost replies.');
}

run().finally(() => fs.rmSync(root, { recursive: true, force: true })).catch(e => { console.error(e); process.exitCode = 1; });
