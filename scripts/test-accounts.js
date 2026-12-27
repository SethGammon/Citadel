#!/usr/bin/env node
'use strict';

// No provider is started. Exercise the real adapter against scripted process
// streams and an isolated home, including path discovery on Windows.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createAccounts } = require('../core/accounts/service');
const { createNative, parseCli, parseCodex, parseLimits } = require('../core/accounts/native');
const { main } = require('./accounts');

function temporary(dir) {
  const folder = path.join(dir, 'fixture ' + fs.readdirSync(dir).length);
  fs.mkdirSync(folder, { mode: 0o700 });
  return folder;
}

// Some Windows app containers refuse link creation even in a new temp
// directory. In that case exercise the exact rejected stat result instead.
async function linkTest(link, create, reject, fake, cleanup = link) {
  try { create(); }
  catch (error) {
    if (!['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) throw error;
    const stat = fs.lstatSync;
    fs.lstatSync = (file, ...args) => file === link ? fake(stat) : stat(file, ...args);
    try { await reject(); }
    finally { fs.lstatSync = stat; }
    return;
  }
  try { await reject(); }
  finally { fs.unlinkSync(cleanup); }
}

async function test(root) {
  const home = temporary(root);
  const project = temporary(root);
  const second = temporary(root);
  const bin = temporary(root);
  const win = process.platform === 'win32';
  const registry = path.join(home, '.citadel-accounts', 'profiles.json');
  const dirs = path.join(home, '.citadel-accounts', 'instances');
  const fixture = 'private-fixture-value';
  const profile = 'demo@example.invalid';
  const env = { PATH: [project, '.', bin].join(path.delimiter), OPENAI_API_KEY: fixture,
    ANTHROPIC_API_KEY: fixture, CLAUDE_CODE_OAUTH_TOKEN: fixture, NODE_OPTIONS: fixture, CODEX_HOME: fixture,
    CLAUDE_CONFIG_DIR: fixture, GITHUB_TOKEN: fixture };
  for (const name of ['gh', 'codex', 'claude']) {
    for (const dir of [bin, project]) {
      fs.writeFileSync(path.join(dir, name + (win ? '.exe' : '')), '', { mode: 0o700 });
    }
  }

  const calls = [];
  const messages = [];
  let actor = profile;
  let gh = '123456';
  let limits = { rateLimits: { primary: { usedPercent: 30, windowDurationMins: 300, resetsAt: 1800000000 } } };
  let mode;
  let duringProbe;
  function start(command, args, options) {
    calls.push({ command, args, options });
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.exitCode = null;
    function close(code) {
      child.exitCode = code;
      child.emit('close', code);
    }
    child.kill = () => close(1);
    if (options.stdio === 'inherit') {
      queueMicrotask(() => close(mode === 'failed' ? 1 : 0));
    } else if (mode === 'timeout') {
      // No response.
    } else if (mode === 'oversized') {
      queueMicrotask(() => child.stdout.write('x'.repeat(1024 * 1024 + 1)));
    } else if (mode === 'missing') {
      queueMicrotask(() => child.emit('error', Object.assign(new Error(fixture), { code: 'ENOENT' })));
    } else if (args[0] === 'app-server') {
      child.stdin.on('end', () => close(0));
      child.stdin.on('data', data => {
        const msg = JSON.parse(data);
        messages.push(msg);
        if (msg.id === undefined) return;
        let result;
        if (msg.id === 1) result = { codexHome: mode === 'wrong-home' ? home : options.env.CODEX_HOME };
        if (msg.id === 2) {
          if (duringProbe) duringProbe();
          result = { account: actor ? { type: 'chatgpt', email: actor } : null, requiresOpenaiAuth: true };
        }
        if (msg.id === 3) result = limits;
        queueMicrotask(() => {
          const line = JSON.stringify({ id: msg.id, result }) + '\n';
          child.stdout.write('{"method":"notice"}\n' + line.slice(0, 6));
          child.stdout.write(line.slice(6));
        });
      });
    } else {
      queueMicrotask(() => {
        const value = args[0] === 'api' ? gh : JSON.stringify({ loggedIn: true, authMethod: 'claude.ai',
          email: actor, orgId: 'fixture-org', configDirectory: options.env.CLAUDE_CONFIG_DIR });
        child.stdout.write(value);
        close(0);
      });
    }
    return child;
  }
  const native = createNative(home, { env, start, timeout: 100 });
  const api = createAccounts({ home, native, terminal: () => true });
  const check = (provider, alias) => api.inspectAccounts(project, { provider, alias }).then(rows => rows[0]);
  const selected = () => api.selectedAccount(project, 'codex');
  const launch = expectedRef => api.launchAccount(project, 'codex', { expectedRef });
  async function run(args, accounts = api, code = 0) {
    let output = '';
    const sink = { write: value => { output += value; } };
    assert.equal(await main(args, { cwd: project, accounts, io: { stdout: sink, stderr: sink } }), code);
    assert.ok(!output.includes(fixture) && !output.includes(profile));
    return output;
  }
  const fail = args => run(args, api, 1);
  assert.deepEqual(api.listAccounts(project), []);
  assert.equal(await selected(), null);
  assert.equal(fs.existsSync(path.dirname(registry)), false);
  assert.throws(() => api.add(home, 'codex', 'work'), { code: 'UNSAFE_ACCOUNT_STORE' });
  for (const alias of ['a/b', '..', '--exec', 'bad;args', 'MixedCase', profile, 'sk-fake', 'a'.repeat(33)]) {
    assert.throws(() => api.add(project, 'codex', alias), { code: 'INVALID_ALIAS' });
  }
  await fail(['add', 'other', 'work']);
  await fail(['login', 'codex', 'work', '--json']);
  await fail(['launch', 'codex', '--', 'arbitrary']);
  await fail(['launch', 'codex', 'arbitrary']);
  await fail(['__proto__']);
  await fail(['--project-root']);
  await fail(['list', '--json', '--json']);
  await fail(['--project-root', project, '--project-root', second]);
  assert.equal(calls.length, 0);
  const work = JSON.parse(await run(['add', 'codex', 'work', '--json']));
  assert.match(work.ref, /^acct_[0-9a-f]{32}$/);
  assert.equal(work.status, 'unbound');
  assert.throws(() => api.add(project, 'codex', 'work'), { code: 'DUPLICATE_ALIAS' });
  await assert.rejects(api.select(project, 'codex', 'work'), { code: 'ACCOUNT_UNBOUND' });
  await assert.rejects(api.interact(project, 'launch', 'codex'), { code: 'NO_SELECTION' });
  const noTerminal = createAccounts({ home, native, terminal: () => false });
  await run(['login', 'codex', 'work'], noTerminal, 1);
  await run(['bind', 'codex', 'work'], noTerminal, 1);
  await run(['logout', 'codex', 'work'], noTerminal, 1);
  await run(['launch', 'codex'], noTerminal, 1);
  assert.equal(calls.length, 0);
  await run(['login', 'codex', 'work']);
  assert.deepEqual(calls[0].args, ['login']);
  assert.equal(calls[0].options.cwd, path.join(dirs, work.ref));
  assert.equal(calls[0].options.env.CODEX_HOME, calls[0].options.cwd);
  assert.deepEqual(calls[1].args, ['app-server']);
  assert.deepEqual(messages.map(m => m.method), ['initialize', 'initialized', 'account/read']);
  assert.deepEqual(messages[2].params, { refreshToken: false });
  assert.equal(await selected(), null);
  assert.equal(JSON.parse(await run(['list', '--json']))[0].status, 'unchecked');
  assert.equal(calls.length, 2);
  await run(['select', 'codex', 'work']);
  assert.equal((await selected()).ref, work.ref);
  assert.equal(await api.selectedAccount(second, 'codex'), null);
  const ready = await check('codex', 'work');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.selected, true);
  assert.deepEqual(ready.limits, { used_percent: 30, window_minutes: 300, resets_at: '2027-01-15T08:00:00.000Z' });
  assert.equal(messages.at(-1).method, 'account/rateLimits/read');
  limits = null;
  assert.equal((await check('codex', 'work')).limits, null);
  assert.equal(parseLimits({ rateLimits: { primary: { usedPercent: 102 } } }), null);
  assert.equal(parseLimits({ rateLimits: { limitId: 'other', primary: { usedPercent: 10 } } }), null);
  await assert.rejects(launch(), { code: 'ACCOUNT_CHANGED' });
  await assert.rejects(launch('wrong'), { code: 'ACCOUNT_CHANGED' });
  await launch(work.ref);
  assert.deepEqual(calls.at(-1).args, []);
  assert.equal(calls.at(-1).options.cwd, project);
  assert.equal(calls.at(-1).options.stdio, 'inherit');
  assert.equal(calls.at(-1).options.env.CODEX_HOME, path.join(dirs, work.ref));
  const personal = api.add(project, 'codex', 'personal');
  assert.notEqual(personal.ref, work.ref);
  await api.bind(project, 'codex', 'personal');
  env.PATH = bin;
  await run(['select', 'codex', 'personal', '--project-root', second]);
  assert.equal((await api.selectedAccount(second, 'codex')).ref, personal.ref);
  assert.equal((await selected()).ref, work.ref);
  assert.throws(() => api.remove(project, 'codex', 'personal'), { code: 'ACCOUNT_IN_USE' });
  const launches = () => calls.filter(c => c.options.stdio === 'inherit').length;
  const count = launches();
  actor = 'new@example.invalid';
  assert.equal((await selected()).status, 'changed');
  await assert.rejects(api.bind(project, 'codex', 'work'), { code: 'IDENTITY_CHANGED' });
  await assert.rejects(launch(work.ref), { code: 'IDENTITY_CHANGED' });
  await fail(['launch', 'codex']);
  actor = null;
  assert.equal((await selected()).status, 'signed-out');
  await assert.rejects(launch(work.ref), { code: 'SIGNED_OUT' });
  actor = profile;
  for (mode of ['timeout', 'wrong-home', 'missing', 'oversized']) {
    assert.equal((await selected()).status, mode === 'missing' ? 'unavailable' : 'unknown');
  }
  mode = null;
  duringProbe = () => api.clear(project, 'codex');
  await assert.rejects(launch(work.ref), { code: 'ACCOUNT_CHANGED' });
  duringProbe = null;
  assert.equal(launches(), count);
  await api.select(project, 'codex', 'work');
  mode = 'failed';
  await assert.rejects(launch(work.ref), { code: 'PROVIDER_FAILED' });
  mode = null;

  const claude = api.add(project, 'claude', 'work');
  await run(['login', 'claude', 'work']);
  assert.deepEqual(calls.at(-2).args, ['auth', 'login']);
  assert.deepEqual(calls.at(-1).args, ['auth', 'status']);
  assert.equal(calls.at(-1).options.env.CLAUDE_CONFIG_DIR, path.join(dirs, claude.ref));
  await run(['select', 'claude', 'work']);
  await run(['launch', 'claude']);
  await run(['logout', 'claude', 'work']);
  assert.deepEqual(calls.at(-1).args, ['auth', 'logout']);
  assert.equal(parseCli(claude, JSON.stringify({ loggedIn: false }), 1, home).status, 'signed-out');
  assert.equal(parseCli(claude, fixture, 1, home).status, 'unknown');
  assert.equal(parseCli(claude, JSON.stringify({ loggedIn: true, authMethod: 'claude.ai',
    email: profile, configDirectory: second }), 0, home).status, 'unknown');
  assert.equal(parseCodex(work, { account: { type: 'apiKey', email: profile } }).status, 'unknown');
  const github = api.add(project, 'github', 'work');
  assert.equal((await check('github', 'work')).status, 'unknown');
  delete env.GITHUB_TOKEN;
  await run(['bind', 'github', 'work']);
  await run(['select', 'github', 'work']);
  assert.deepEqual(calls.at(-1).args, ['api', '--hostname', 'github.com', 'user', '--jq', '.id']);
  const prior = calls.length;
  for (const action of ['login', 'logout']) await fail([action, 'github', 'work']);
  await fail(['launch', 'github']);
  assert.equal(calls.length, prior);
  assert.equal((await api.selectedAccount(project, 'github')).ref, github.ref);
  gh = '123457';
  assert.equal((await api.selectedAccount(project, 'github')).status, 'changed');
  const json = await run(['status', '--json']);
  assert.equal(JSON.parse(json).length, 4);
  assert.ok(!json.includes('"123457"') && !json.includes('fingerprint') && !json.includes('fixture-org'));
  for (const call of calls) {
    assert.equal(call.options.shell, false);
    assert.equal(path.dirname(call.command), bin);
    assert.ok(!JSON.stringify(call.options.env).includes(fixture));
    assert.ok(!call.options.env.PATH.split(path.delimiter).includes(project));
  }
  assert.equal(env.CODEX_HOME, fixture);
  assert.deepEqual(fs.readdirSync(project), fs.readdirSync(bin));
  const raw = fs.readFileSync(registry, 'utf8');
  for (const hidden of [fixture, profile, 'fixture-org', '"123456"', home, project]) assert.ok(!raw.includes(hidden));
  const parsed = JSON.parse(raw);
  for (const broken of ['{', JSON.stringify({ ...parsed, command: 'unsafe' }),
    JSON.stringify({ ...parsed, entries: [...parsed.entries, parsed.entries[0]] }),
    JSON.stringify({ ...parsed, projects: [...parsed.projects, parsed.projects[0]] }),
    raw.replace(work.ref, '../escape'), raw.replace(work.ref, personal.ref)]) {
    fs.writeFileSync(registry, broken);
    assert.throws(() => api.listAccounts(project), { code: 'INVALID_ACCOUNT_STORE' });
  }
  fs.writeFileSync(registry, raw);
  const other = path.join(home, 'alias');
  await linkTest(registry, () => fs.linkSync(registry, other),
    () => assert.throws(() => api.listAccounts(project), { code: 'UNSAFE_ACCOUNT_STORE' }),
    stat => Object.assign(stat(registry), { nlink: 2 }), other);
  if (!win) {
    fs.chmodSync(registry, 0o644);
    assert.throws(() => api.listAccounts(project), { code: 'UNSAFE_ACCOUNT_STORE' });
    fs.chmodSync(registry, 0o600);
  }
  const lock = path.join(home, '.citadel-accounts', '.updating');
  fs.mkdirSync(lock);
  assert.throws(() => api.clear(project, 'codex'), { code: 'ACCOUNT_STORE_BUSY' });
  fs.rmdirSync(lock);
  const instance = path.join(dirs, personal.ref);
  fs.rmdirSync(instance);
  assert.equal((await check('codex', 'personal')).status, 'unavailable');
  await linkTest(instance, () => fs.symlinkSync(second, instance, win ? 'junction' : 'dir'),
    () => assert.rejects(check('codex', 'personal'), { code: 'UNSAFE_ACCOUNT_STORE' }),
    () => ({ isDirectory: () => false, isSymbolicLink: () => true }));
  api.clear(second, 'codex');
  api.remove(project, 'codex', 'personal');
  assert.notEqual(api.add(project, 'codex', 'personal').ref, personal.ref);
  await run(['clear', 'codex']);
  await run(['remove', 'codex', 'work']);
  assert.equal(fs.existsSync(path.join(dirs, work.ref)), true);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-accounts-'));
test(fs.realpathSync.native(root)).then(() => console.log('Account isolation, native adapters, CLI and handoff passed.'))
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => fs.rmSync(root, { recursive: true, force: true }));
