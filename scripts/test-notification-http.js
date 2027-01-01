#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { reviewGitHubInbox } = require('../core/hooks/decision-guidance');

const cutoff = '2026-01-01T12:00:00Z';
const newer = '2026-01-01T12:00:01Z';
const account = { id: 42, login: 'fixture-owner' };
const session = Object.freeze({ githubUserId: account.id });
function row(id, reason, type, updated_at = cutoff) {
  return { id: String(id), unread: true, updated_at, reason,
    repository: { full_name: 'fixture/project' }, subject: { type } };
}

async function main() {
  let rows = [
    row(200, 'mention', 'Issue', newer),
    ...Array.from({ length: 121 }, (_, i) => row(1 + i, 'ci_activity', 'CheckSuite')),
    ...Array.from({ length: 5 }, (_, i) => row(122 + i, 'subscribed', 'PullRequest')),
    row(127, 'subscribed', 'Release'), row(128, 'subscribed', 'Release'),
  ];
  const writes = [];
  const pages = [];
  let mode = 'normal';
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    if (req.headers.authorization !== 'Bearer offline-fixture') return send(401, {});
    if (req.method === 'GET' && url.pathname === '/user') return send(200, account);
    if (req.method === 'GET' && url.pathname === '/notifications') {
      const page = Number(url.searchParams.get('page'));
      if (!Number.isInteger(page) || page < 1 || url.searchParams.get('per_page') !== '100'
          || url.searchParams.get('all') !== 'false') return send(400, {});
      pages.push(page);
      if (mode === 'partial') {
        res.setHeader('Link', '</notifications?page=2>; rel="next"');
        return send(200, rows.slice(0, 4));
      }
      if (mode === 'redirect') {
        res.writeHead(302, { Location: '/unexpected' });
        return res.end();
      }
      return send(200, rows.slice((page - 1) * 100, page * 100));
    }
    if (req.method === 'PUT' && req.url === '/notifications') {
      let body = '';
      for await (const chunk of req) body += chunk;
      writes.push([req.headers['content-type'], body]);
      if (mode === 'queued') return send(202, { message: 'pending' });
      if (body !== JSON.stringify({ last_read_at: cutoff, read: true })) return send(422, {});
      rows = rows.filter(r => r.updated_at > cutoff);
      res.writeHead(205, { 'Content-Length': 0 });
      return res.end();
    }
    return send(404, {});
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const origin = 'http://127.0.0.1:' + server.address().port;
    // Only this fixture translates the fixed GitHub origin to loopback.
    // No provider credentials or external connections are used.
    const githubFetch = async (url, options) => {
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://api.github.com');
      assert.equal(options.redirect, 'error');
      assert.equal(options.cache, 'no-store');
      const target = origin + parsed.pathname + parsed.search;
      const response = await fetch(target, {
        ...options, headers: { ...options.headers, Authorization: 'Bearer offline-fixture' },
      });
      assert.equal(response.url, target);
      return { url, status: response.status, redirected: response.redirected,
        headers: response.headers, body: response.body, json: () => response.json() };
    };
    const run = (present, extra = {}) => reviewGitHubInbox({
      ownerSession: session, isActive: current => current === session, githubFetch, present,
      through: cutoff, expectedCount: 128, ...extra,
    });
    const approve = preview => ({ session, preview, choice: 'approve' });
    const unexpected = () => assert.fail('should not ask for approval');
    assert.equal((await run(unexpected, { through: undefined, expectedCount: undefined })).status, 'protected');
    assert.equal((await run(unexpected, { expectedCount: 127 })).status, 'stale');
    await assert.rejects(run(unexpected, { through: 'invalid' }), /timestamp/);
    mode = 'partial';
    await assert.rejects(run(unexpected), /Incomplete notification page/);
    mode = 'redirect';
    await assert.rejects(run(unexpected), /fetch failed|redirect/i);
    mode = 'normal';
    assert.equal((await run(() => 'yes')).status, 'denied');
    assert.equal((await run(preview => ({ ...approve(preview), session: { ...session } }))).status, 'denied');
    assert.equal((await run(preview => {
      rows[1].reason = 'review_requested';
      return approve(preview);
    })).status, 'stale');
    rows[1].reason = 'ci_activity';
    assert.deepEqual(writes, []);
    pages.length = 0;
    const outcome = await run(preview => {
      assert.equal(preview.inbox.login, account.login);
      assert.equal(preview.inbox.threads.length, 128);
      assert.equal(preview.cutoff, cutoff);
      rows.unshift(row(201, 'review_requested', 'PullRequest', newer),
        row(202, 'subscribed', 'RepositoryAdvisory', newer));
      return approve(preview);
    });
    assert.deepEqual(outcome, { status: 'observed-read', accepted: true });
    assert.deepEqual(pages, [1, 2, 1, 2, 1]);
    assert.deepEqual(rows.map(r => r.id), ['201', '202', '200']);
    assert.deepEqual(writes, [['application/json', JSON.stringify({ last_read_at: cutoff, read: true })]]);
    assert.equal((await run(unexpected)).status, 'stale');
    assert.equal(writes.length, 1);
    mode = 'queued';
    rows.push(row(203, 'ci_activity', 'CheckSuite'));
    assert.deepEqual(await run(approve, { expectedCount: 1 }), { status: 'unverified', accepted: true });
    assert.equal(writes.length, 2);
    console.log('Notification HTTP flow passed: 128 reviewed, three later alerts preserved, queued result unverified.');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
