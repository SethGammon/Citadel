#!/usr/bin/env node
'use strict';

// Explicit, owner-operated Codespaces entry point. Never auto-start from
// checkout, a hook, a pull request, a workflow or a model-facing tool.
const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { reviewGitHubInbox } = require('./notification-read');

const port = 4617;
const cookie = '__Host-citadel-inbox';
const origin = 'https://api.github.com';
const secret = () => randomBytes(24).toString('hex');
const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const equal = (a, b) => typeof a === 'string' && typeof b === 'string' && b.length > 0
  && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

function layout(title, body) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Citadel | Inbox review</title>
<style>
*{box-sizing:border-box}body{background:#101c25;color:#f2f4ed;font:17px/1.5 system-ui;margin:0}
main{max-width:42rem;margin:auto;padding:2rem 1.2rem}h1{line-height:1.12;font-size:2rem}
small,a{color:#a9e1cd}ol{padding-left:1.6rem}li{overflow-wrap:anywhere;padding:.5rem 0;border-top:1px solid #45535b}
details{margin:1.4rem 0}summary{cursor:pointer}input,button{font:inherit;border-radius:.5rem;padding:.8rem;width:100%;margin:.45rem 0}
button{background:#a9e1cd;color:#101c25;font-weight:bold;border:1px solid #a9e1cd;cursor:pointer}
button[value=cancel]{color:inherit;background:none}footer{border-top:1px solid #45535b;margin-top:2rem;padding-top:1rem}
</style><main><small>CITADEL / PRIVATE INBOX</small><h1>${escape(title)}</h1>${body}
<footer><a href="https://github.com/settings/notifications" target="_blank" rel="noreferrer noopener">GitHub notification settings ↗</a>
<p>To silence workflow alerts only, select <strong>System → Actions → Don’t notify</strong> and save.
Leave mentions, review requests and security alerts enabled. This page cannot change delivery settings.</p></footer></main></html>`;
}

function reviewPage(preview, csrf) {
  const { inbox, expiresAt, cutoff } = preview;
  const groups = new Map();
  for (const t of inbox.threads) {
    const label = t.repository + ' · ' + t.type;
    groups.set(label, (groups.get(label) || 0) + 1);
  }
  return layout('Review ' + inbox.threads.length + ' unread notifications',
    `<p>Signed in as <b>${escape(inbox.login)}</b> (#${inbox.id}).</p>
    <p>Mark as read through <b>${escape(cutoff)}</b> inclusive. Later updates stay unread.
    This does not delete or unsubscribe from any thread.</p>
    <ul>${[...groups].map(([name, count]) => '<li>' + count + ' × ' + escape(name) + '</li>').join('')}</ul>
    <details><summary>Inspect every thread</summary><ol>${inbox.threads.map(t =>
      '<li>' + escape(t.repository) + ' · ' + escape(t.type) + ' #' + escape(t.id) +
      '<br><small>' + escape(t.reason) + ' · ' + escape(t.updated) + '</small></li>').join('')}</ol></details>
    <p>Expires at ${new Date(expiresAt).toISOString().slice(11, 19)} UTC.
    GitHub applies a time cutoff. A backdated update arriving after the last check could be included.</p>
    <form method="post" action="/decide"><input type="hidden" name="review" value="${csrf}">
    <button type="submit" name="choice" value="cancel">Cancel</button>
    <button type="submit" name="choice" value="approve">Mark these ${inbox.threads.length} as read</button></form>`);
}

async function fields(req, expected) {
  if (!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type'] || '')) throw new Error('Invalid form');
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 512) throw new Error('Oversize form');
  }
  const data = new URLSearchParams(raw);
  if (data.size !== expected.length || !expected.every(key => data.getAll(key).length === 1)) {
    throw new Error('Invalid fields');
  }
  return data;
}

function optionsFor(env, args) {
  const [through, count] = args;
  if (env.CODESPACES !== 'true' || env.CI || env.GITHUB_ACTIONS ||
      !/^[a-z0-9-]{1,80}$/.test(env.CODESPACE_NAME || '') ||
      env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN !== 'app.github.dev' ||
      !/^[a-z0-9-]{1,39}$/i.test(env.GITHUB_USER || '')) throw new Error('Private Codespace required');
  if (args.length !== 2 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(through)
      || !Number.isFinite(Date.parse(through)) || new Date(through).toISOString().replace('.000Z','Z') !== through
      || Date.parse(through) >= Date.now() || !/^[1-9]\d{0,3}$/.test(count) || Number(count) >= 2000) {
    throw new Error('Invalid cutoff or maximum count');
  }
  return {
    site: 'https://' + env.CODESPACE_NAME + '-' + port + '.app.github.dev',
    login: env.GITHUB_USER, through, limit: Number(count),
  };
}

async function createHost({ site, login, through, limit }, token, transport = fetch) {
  if (!token || typeof token !== 'string' || /\s/.test(token)) throw new Error('Missing credential');
  const expires = Date.now() + 10 * 60 * 1000;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit >= 2000 || !through) throw new Error('Batch bounds required');
  let phase = 'pair', attempts = 0;
  const pair = randomBytes(10).toString('hex');
  const sid = secret(), csrf = secret();
  const active = () => phase !== 'closed' && Date.now() < expires;
  const close = () => { phase = 'closed'; token = null; };
  async function githubFetch(url, options) {
    if (!active()) throw new Error('Expired');
    const path = url.slice(origin.length);
    const allowed = options.method === 'GET'
      ? path === '/user' || /^\/notifications\?all=false&per_page=100&page=[1-9]\d*$/.test(path)
      : options.method === 'PUT' && path === '/notifications' && phase === 'writing';
    if (!url.startsWith(origin + '/') || !allowed) throw new Error('Unexpected request');
    const response = await transport(url, { ...options, redirect: 'error', cache: 'no-store',
      headers: { ...options.headers, Authorization: 'Bearer ' + token } });
    if (response.redirected || response.url !== url) throw new Error('Unexpected destination');
    if (path === '/user' && response.headers.get('x-oauth-scopes')?.trim() !== 'notifications') {
      throw new Error('Dedicated notifications scope required');
    }
    return response;
  }
  const res = await githubFetch(origin + '/user', {
    method: 'GET', headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000),
  });
  if (res.status !== 200) throw new Error('Identity unavailable');
  const owner = await res.json();
  if (!Number.isSafeInteger(owner.id) || owner.id < 1 || typeof owner.login !== 'string'
      || owner.login.toLowerCase() !== login.toLowerCase()) throw new Error('Wrong Codespace owner');
  const session = Object.freeze({ githubUserId: owner.id });
  let resolveDecision, result, preview;
  const cancel = () => {
    close();
    resolveDecision?.(null);
  };
  const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, async (req, out) => {
    function send(status, html) {
      out.writeHead(status, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, private',
        'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        'X-Frame-Options': 'DENY',
      });
      out.end(html);
    }
    const reject = () => send(403, layout('Review unavailable', 'No action was authorized by this request.'));
    try {
      if (!active()) return reject();
      if (req.method === 'GET' && req.url === '/' && phase === 'pair') {
        return send(200, layout('Pair this tab',
          '<form action="/pair" method="post" autocomplete="off"><label>One-time code from your Codespace' +
          '<input name="pair" required maxlength="20" autocapitalize="none" spellcheck="false"></label><button>Review inbox</button></form>'));
      }
      if (req.method !== 'POST' || req.headers.origin !== site ||
          (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) return reject();
      if (req.url === '/pair') {
        const form = await fields(req, ['pair']);
        if (!active() || phase !== 'pair') return reject();
        if (!equal(form.get('pair'), pair)) {
          if (++attempts >= 5) cancel();
          return reject();
        }
        phase = 'loading';
        let display;
        const ready = new Promise(resolve => { display = resolve; });
        result = reviewGitHubInbox({
          ownerSession: session, isActive: candidate => active() && candidate === session,
          through, githubFetch,
          present: value => {
            if (value.inbox.threads.length > limit || !active()) return null;
            preview = value;
            return new Promise(resolve => { resolveDecision = resolve; display(value); });
          },
        }).catch(() => ({ status: 'unverified' }));
        const view = await Promise.race([ready, result]);
        if (!active() || !preview || view !== preview) {
          cancel();
          return send(200, layout('No write made', view.status === 'empty'
            ? 'No unread notifications remain through that cutoff.'
            : 'The batch is protected, over the limit, incomplete or unavailable. Check GitHub directly.'));
        }
        phase = 'review';
        out.setHeader('Set-Cookie', cookie + '=' + sid + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=300');
        return send(200, reviewPage(preview, csrf));
      }
      if (req.url !== '/decide') return reject();
      const form = await fields(req, ['review', 'choice']);
      const cookies = (req.headers.cookie || '').split(/;\s*/).filter(c => c.startsWith(cookie + '='));
      if (!active() || phase !== 'review' || cookies.length !== 1 || !equal(cookies[0], cookie + '=' + sid)
          || !equal(form.get('review'), csrf) || !['cancel','approve'].includes(form.get('choice'))) return reject();
      phase = 'writing';
      resolveDecision({ session, preview, choice: form.get('choice') });
      const outcome = await result;
      close();
      out.setHeader('Set-Cookie', cookie + '=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      if (outcome.status === 'observed-read') {
        return send(200, layout('Read-back verified', 'No unread notifications remain through ' +
          escape(preview.cutoff) + '. Later alerts were outside this batch.'));
      }
      if (outcome.status === 'denied' || outcome.status === 'stale') {
        return send(200, layout('No write made', 'Review cancelled, expired or changed.'));
      }
      return send(200, layout('Result unverified', 'Check your GitHub inbox. Do not repeat the write.'));
    } catch {
      if (!out.headersSent) reject();
    }
  });
  server.on('close', cancel);
  return { server, pair, cancel, active };
}

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Private interactive terminal required');
  const opts = optionsFor(process.env, process.argv.slice(2));
  const credential = process.env.CITADEL_INBOX_TOKEN;
  delete process.env.CITADEL_INBOX_TOKEN;
  const host = await createHost(opts, credential);
  host.server.once('error', () => { host.cancel(); process.exitCode = 1; });
  host.server.listen(port, '127.0.0.1', () => {
    console.log('Keep port ' + port + ' private. Open ' + opts.site);
    console.log('One-time pairing code (keep private): ' + host.pair);
  });
  const timer = setInterval(() => {
    if (!host.active()) {
      clearInterval(timer);
      host.cancel();
      host.server.close();
    }
  }, 1000);
  timer.unref();
}

if (require.main === module) main().catch(() => {
  console.error('Inbox host unavailable. Check the Codespace owner, cutoff, limit and notifications-only credential.');
  process.exitCode = 1;
});
module.exports = { createHost, optionsFor };
