#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createHost, optionsFor } = require('../core/hooks/github-inbox-host');

const env = {
  CODESPACES: 'true', CODESPACE_NAME: 'private-preview',
  GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: 'app.github.dev', GITHUB_USER: 'owner',
};
const through = '2026-02-01T12:00:00Z';
const opts = optionsFor(env, [through, '128']);
const credential = 'synthetic-offline-credential';
const thread = (id, reason = 'ci_activity', type = 'CheckSuite', updated_at = through) => ({
  id: String(id), unread: true, reason, updated_at, subject: { type },
  repository: { full_name: 'owner/test<script>bad</script>' },
});

function fixture() {
  const f = {
    user: { id: 42, login: 'owner' }, scopes: 'notifications', writes: [], errors: [],
    rows: Array.from({ length: 121 }, (_, i) => thread(i + 1)).concat(
      Array.from({ length: 5 }, (_, i) => thread(i + 122, 'subscribed', 'PullRequest')),
      thread(127, 'subscribed', 'Release'), thread(128, 'subscribed', 'Release'),
      thread(129, 'mention', 'Issue', '2026-02-01T12:00:01Z')),
  };
  f.fetch = async (url, init) => {
    const { pathname, searchParams, origin } = new URL(url);
    if (origin !== 'https://api.github.com' || init.headers.Authorization !== 'Bearer ' + credential
        || init.redirect !== 'error' || init.cache !== 'no-store') f.errors.push('unsafe request');
    const reply = (data, status = 200) => ({
      url, status, redirected: false, headers: new Headers({ 'X-OAuth-Scopes': f.scopes }),
      json: async () => structuredClone(data),
    });
    if (init.method === 'GET' && pathname === '/user') return reply(f.user);
    if (init.method === 'GET' && pathname === '/notifications') {
      const start = (Number(searchParams.get('page')) - 1) * 100;
      return reply(f.rows.slice(start, start + 100));
    }
    f.writes.push([init.method, url, JSON.parse(init.body)]);
    if (f.queued) return reply(null, 202);
    f.rows = f.rows.filter(t => t.updated_at > through);
    return reply(null, 205);
  };
  return f;
}

async function withHost(run, options = opts) {
  const f = fixture();
  const host = await createHost(options, credential, f.fetch);
  host.server.listen(0, '127.0.0.1');
  await once(host.server, 'listening');
  const base = 'http://127.0.0.1:' + host.server.address().port;
  async function send(path, form, cookie = '', site = opts.site) {
    const response = await fetch(base + path, form ? {
      method: 'POST', headers: { Origin: site, Cookie: cookie }, body: new URLSearchParams(form),
    } : {});
    const page = await response.text();
    assert.equal(response.headers.get('cache-control'), 'no-store, private');
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.ok(!page.includes(credential) && !page.includes(host.pair) && !page.includes('<script>'));
    return { page, status: response.status, cookie: response.headers.get('set-cookie') };
  }
  async function pair() {
    const r = await send('/pair', { pair: host.pair });
    assert.equal(r.status, 200);
    if (!r.cookie) return r;
    assert.match(r.cookie, /^__Host-citadel-inbox=.*; Secure; HttpOnly; SameSite=Strict; Path=\/; Max-Age=300$/);
    return { ...r, cookie: r.cookie.split(';')[0], review: r.page.match(/name="review" value="([a-f0-9]+)"/)[1] };
  }
  try {
    await run({ f, host, send, pair });
    assert.deepEqual(f.errors, []);
  } finally {
    host.cancel();
    host.server.close();
    host.server.closeAllConnections();
  }
}

async function test() {
  for (const change of [{ CI: '1' }, { GITHUB_ACTIONS: 'true' }, { CODESPACES: 'false' },
    { CODESPACE_NAME: 'other.site' }, { GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: 'bad.example' }]) {
    assert.throws(() => optionsFor({ ...env, ...change }, [through, '128']));
  }
  for (const args of [[], ['yesterday', '128'], [through, '0'], [through,'128','approve']]) {
    assert.throws(() => optionsFor(env, args));
  }
  for (const scopes of ['repo', 'notifications, repo', '']) {
    const f = fixture();
    f.scopes = scopes;
    await assert.rejects(createHost(opts, credential, f.fetch), /scope/);
  }
  await assert.rejects(createHost(opts, undefined, fixture().fetch), /credential/);
  await assert.rejects(createHost({ ...opts, login: 'other' }, credential, fixture().fetch), /owner/);

  await withHost(async ({ f, host, send, pair }) => {
    assert.match((await send('/')).page, /Pair this tab/);
    assert.equal((await send('/pair', { pair: host.pair }, '', 'https://bad.example')).status, 403);
    assert.equal((await send('/pair', { pair: 'bad' })).status, 403);
    const { page, cookie, review } = await pair();
    assert.match(page, /Review 128 unread/);
    assert.match(page, /test&lt;script&gt;/);
    assert.match(page, /github\.com\/settings\/notifications/);
    assert.equal((await send('/pair', { pair: host.pair })).status, 403);
    const body = { review, choice: 'approve' };
    for (const response of [
      await send('/decide', body),
      await send('/decide', body, cookie, 'https://bad.example'),
      await send('/decide', { ...body, review: 'other' }, cookie),
      await send('/decide', { ...body, method: 'DELETE' }, cookie),
      await send('/decide', { ...body, choice: 'yes' }, cookie),
      await send('/decide', [...Object.entries(body), ['choice', 'approve']], cookie),
    ]) assert.equal(response.status, 403);
    assert.equal(f.writes.length, 0);
    f.rows.push(thread(130, 'review_requested', 'PullRequest', '2026-02-02T12:00:00Z'),
      thread(131, 'subscribed', 'RepositoryAdvisory', '2026-02-02T12:00:01Z'));
    const replies = await Promise.all([send('/decide', body, cookie), send('/decide', body, cookie)]);
    assert.deepEqual(replies.map(x => x.status).sort(), [200, 403]);
    assert.match(replies.find(x => x.status === 200).page, /Read-back verified/);
    assert.deepEqual(f.writes, [['PUT', 'https://api.github.com/notifications', { last_read_at: through, read: true }]]);
    assert.deepEqual(f.rows.map(t => t.id), ['129','130','131']);
  });
  for (const mode of ['protected','cancel','drift','logout','queue','limit','lockout']) {
    await withHost(async ({ f, host, send, pair }) => {
      if (mode === 'lockout') {
        for (let i = 0; i < 5; i++) await send('/pair', { pair: 'wrong' });
        assert.equal((await send('/pair', { pair: host.pair })).status, 403);
      } else {
        if (mode === 'protected') f.rows[0].reason = 'mention';
        const r = await pair();
        if (mode === 'protected' || mode === 'limit') {
          assert.match(r.page, /No write made/);
          assert.equal(r.cookie, null);
        } else {
          if (mode === 'drift') f.user.id++;
          if (mode === 'logout') host.cancel();
          if (mode === 'queue') f.queued = true;
          const response = await send('/decide', { review: r.review, choice: mode === 'cancel' ? 'cancel' : 'approve' }, r.cookie);
          if (mode === 'logout') assert.equal(response.status, 403);
          else assert.match(response.page, mode === 'queue' ? /Result unverified/ : /No write made/);
        }
      }
      assert.equal(f.writes.length, mode === 'queue' ? 1 : 0);
    }, mode === 'limit' ? { ...opts, limit: 127 } : opts);
  }
  console.log('Private inbox host passed: owner, scope, pairing, CSRF, replay, drift, protected alerts, 128-thread write and read-back.');
}

async function browserTest() {
  const { chromium } = require('playwright');
  const http = require('node:http');
  const browser = await chromium.launch();
  try {
    for (const width of [390, 1366]) {
      let host, page;
      const inbox = fixture();
      // Bind before constructing the host so the form Origin is exactly
      // the browser's real loopback origin. Never rewrite browser headers.
      const listener = http.createServer((req, res) => host.server.emit('request', req, res));
      listener.listen(0, '127.0.0.1');
      await once(listener, 'listening');
      const site = 'http://127.0.0.1:' + listener.address().port;
      try {
        host = await createHost({ ...opts, site }, credential, inbox.fetch);
        page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width === 390 });
        page.setDefaultTimeout(10000);
        const hasOverflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        await page.goto(site);
        await page.getByLabel('One-time code from your Codespace').fill(host.pair);
        await page.getByRole('button', { name: 'Review inbox' }).click();
        await page.getByRole('heading', { name: 'Review 128 unread notifications' }).waitFor();
        await page.locator('summary').click();
        assert.equal(await page.locator('ol li').count(), 128);
        assert.equal(await hasOverflow(), false);
        assert.equal(await page.locator('script').count(), 0);
        assert.equal(await page.getByRole('link').getAttribute('href'), 'https://github.com/settings/notifications');
        assert.equal(inbox.writes.length, 0);
        await page.locator('summary').click();
        const approve = width === 390;
        await page.getByRole('button', { name: approve ? 'Mark these 128 as read' : 'Cancel' }).click();
        await page.getByRole('heading', { name: approve ? 'Read-back verified' : 'No write made' }).waitFor();
        assert.equal(inbox.writes.length, approve ? 1 : 0);
        assert.equal(inbox.rows.length, approve ? 1 : 129);
        assert.equal(inbox.rows.at(-1).reason, 'mention');
        assert.equal(await hasOverflow(), false);
        assert.equal((await page.context().cookies()).length, 0);
        assert.deepEqual(inbox.errors, []);
        console.log('Browser passed at ' + width + 'px: ' + (approve ? 'approve and read back' : 'cancel without writing'));
      } finally {
        host?.cancel();
        await page?.close();
        listener.close();
        listener.closeAllConnections();
      }
    }
  } finally {
    await browser.close();
  }
}

const run = process.argv.includes('--browser') ? browserTest : test;
run().catch(error => { console.error(error); process.exitCode = 1; });
