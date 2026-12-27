#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { createAccounts } = require('../core/accounts/service');
const { createServer } = require('./dashboard-server');
const { createWork } = require('../core/progress/work');
const { digest } = require('../core/progress/store');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-progress-dashboard-'));
const home = fs.mkdtempSync(path.join(root, 'home-'));
const project = fs.mkdtempSync(path.join(root, 'checkout-'));
const realUser = os.userInfo;
let server;

async function run() {
  // Never inspect the developer's own profiles.
  os.userInfo = () => ({ ...realUser(), homedir: home });
  const api = createAccounts({ home, terminal: () => true, native: {
    probe: async e => ({ status: 'observed', fingerprint: digest('private-' + e.alias) }),
  } });
  for (const alias of ['selected', 'private-work']) {
    api.add(project, 'codex', alias);
    await api.bind(project, 'codex', alias);
  }
  await api.select(project, 'codex', 'selected');
  const work = createWork({ project, home, api, inspect: () => ({
    head: 'b'.repeat(40), changed: 4, fingerprint: digest('private-files'),
  }) });
  await work.run('start', { provider: 'codex', id: 'checkpoint', next: 'verify' });
  server = createServer({ projectRoot: project });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const get = async route => {
    const response = await fetch(base + '/api/' + route);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(response.headers.get('access-control-allow-origin'), null);
    const body = await response.json();
    assert.equal(body.schema, 1);
    assert.deepEqual(body.source_files, []);
    assert.doesNotMatch(JSON.stringify(body), /acct_|private-files|fingerprint|profiles\.json|instance_dir/);
    return body.data;
  };
  const local = await get('accounts');
  assert.equal(local.profiles.length, 1);
  assert.equal(local.selections[0].status, 'unchecked');
  assert.equal(local.jobs[0].id, 'checkpoint');
  assert(!JSON.stringify(local).includes('private-work'));
  const first = await get('progress');
  assert.equal(first.demo, false);
  assert.equal(first.scan, null);
  assert.equal(first.decisions.blocked, null);
  assert(!JSON.stringify(first).includes('checkpoint'));
  await work.run('check', { all: true });
  assert.equal((await get('accounts')).profiles.length, 2);
  await work.run('check');
  assert.equal((await get('accounts')).profiles.length, 1);
  for (const panel of ['accounts', 'progress']) {
    const example = await get(panel + '?demo=1');
    assert.equal(example.demo, true);
    assert.equal((await get(panel)).demo, false);
    assert(!JSON.stringify(example).includes('private-work'));
    for (const query of ['?project-root=any', '?demo=0', '?demo=1&demo=1', '?launch=1', '?all=1']) {
      const response = await fetch(base + '/api/' + panel + query);
      assert.equal(response.status, 400);
      await response.text();
    }
    const response = await fetch(base + '/api/' + panel, { method: 'POST', body: '{}' });
    assert.equal(response.status, 405);
    await response.text();
  }
  const assets = ['/', '/progress.js', '/progress.css'];
  for (const asset of assets) {
    const response = await fetch(base + asset);
    assert.equal(response.status, 200);
    const source = await response.text();
    if (asset === '/') assert.match(source, /progress\.js/);
    else assert.doesNotMatch(source, /innerHTML|outerHTML|eval\(|insertAdjacentHTML|XMLHttpRequest|\.sendBeacon\(/);
  }
  fs.writeFileSync(path.join(home, '.citadel-accounts', 'profiles.json'), 'PRIVATE_CONTENT');
  const broken = await fetch(base + '/api/accounts');
  assert.equal(broken.status, 503);
  assert.doesNotMatch(await broken.text(), /PRIVATE_CONTENT|profiles\.json|home-/);
  assert.equal((await get('accounts?demo=1')).demo, true);
  console.log('Development dashboard passed: private projections, opt-in alias visibility, sample isolation, no mutations or project overrides.');
}

run().finally(() => {
  os.userInfo = realUser;
  if (server) { server.close(); server.closeAllConnections(); }
  fs.rmSync(root, { force: true, recursive: true });
}).catch(e => { console.error(e); process.exitCode = 1; });
