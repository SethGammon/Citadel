'use strict';

// Host-only capability. Neither the shell nor model input can supply the
// authenticated session, the credential-bound transport or a decision.
const MAX_PAGES = 20;
const TTL_MS = 5 * 60 * 1000;
const ELIGIBLE = new Set(['ci_activity/CheckSuite', 'subscribed/PullRequest', 'subscribed/Release']);

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)
      || !Number.isFinite(Date.parse(value))
      || new Date(value).toISOString().replace('.000Z', 'Z') !== value) {
    throw new Error('Invalid notification timestamp');
  }
  return value;
}

async function identity(request) {
  const { status, data } = await request('GET', '/user');
  if (status !== 200 || !Number.isSafeInteger(data?.id) || data.id < 1
      || typeof data.login !== 'string' || !data.login) throw new Error('Unverified GitHub identity');
  return { id: data.id, login: data.login };
}

async function snapshot(request, accountId, cutoff) {
  const account = await identity(request);
  if (account.id !== accountId) return null;
  const threads = [];
  const seen = new Set();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { status, data } = await request('GET', '/notifications?all=false&per_page=100&page=' + page);
    if (status !== 200 || !Array.isArray(data) || data.length > 100) throw new Error('Incomplete inbox');
    for (const row of data) {
      if (typeof row?.id !== 'string' || !/^[1-9]\d*$/.test(row.id) || seen.has(row.id)
          || row.unread !== true || typeof row.repository?.full_name !== 'string'
          || !row.repository.full_name || typeof row.reason !== 'string'
          || typeof row.subject?.type !== 'string') throw new Error('Invalid inbox row');
      seen.add(row.id);
      const updated = timestamp(row.updated_at);
      if (cutoff && updated > cutoff) continue;
      threads.push(Object.freeze({
        id: row.id, updated, repository: row.repository.full_name,
        reason: row.reason, type: row.subject.type,
      }));
    }
    if (data.length < 100) {
      const check = await identity(request);
      if (account.id !== check.id || account.login !== check.login) throw new Error('GitHub identity changed');
      threads.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      return Object.freeze({ ...account, threads: Object.freeze(threads) });
    }
  }
  throw new Error('Inbox exceeds review limit');
}

function eligible(thread) {
  return ELIGIBLE.has(thread.reason + '/' + thread.type);
}

// Call from a trusted host before dispatch. Keep decide and ownerSession
// private. Only the reviewed data may be sent to a renderer or an agent.
async function prepareNotificationRead({ request, ownerSession, isActive, through, expectedCount, now = Date.now }) {
  if (!ownerSession || typeof ownerSession !== 'object' || typeof request !== 'function'
      || typeof isActive !== 'function' || isActive(ownerSession) !== true) {
    throw new Error('Authenticated host session required');
  }
  const accountId = ownerSession.githubUserId;
  if (!Number.isSafeInteger(accountId) || accountId < 1) throw new Error('Expected account required');
  if (through !== undefined) timestamp(through);
  if (expectedCount !== undefined && (!Number.isSafeInteger(expectedCount) || expectedCount < 1)) {
    throw new Error('Invalid expected batch size');
  }
  const inbox = await snapshot(request, accountId, through);
  if (!inbox || isActive(ownerSession) !== true) return { status: 'wrong-account' };
  if (expectedCount !== undefined && inbox.threads.length !== expectedCount) return { status: 'stale' };
  if (inbox.threads.length === 0) return { status: 'empty' };
  // GitHub's cutoff is inclusive. Never silently filter a protected thread
  // out of the preview while letting the bulk endpoint mark it read.
  if (!inbox.threads.every(eligible)) return { status: 'protected' };
  const cutoff = inbox.threads.reduce((max, t) => t.updated > max ? t.updated : max, '');
  const issued = now();
  if (!Number.isSafeInteger(issued) || Date.parse(cutoff) >= issued - 1000) {
    return { status: 'unstable' };
  }
  const preview = Object.freeze({
    action: 'github.notifications.markRead', host: 'api.github.com',
    inbox, cutoff, expiresAt: issued + TTL_MS,
  });
  let consumed = false;
  function current() {
    const time = now();
    return Number.isSafeInteger(time) && time >= issued && time < preview.expiresAt
      && ownerSession.githubUserId === accountId && isActive(ownerSession) === true;
  }

  async function decide(session, reviewed, decision) {
    if (consumed) return { status: 'consumed' };
    consumed = true; // Claim synchronously before any asynchronous work.
    if (session !== ownerSession || reviewed !== preview || decision !== 'approve' || !current()) {
      return { status: 'denied' };
    }
    const latest = await snapshot(request, accountId, cutoff);
    if (JSON.stringify(latest) !== JSON.stringify(inbox) || !current()) return { status: 'stale' };
    let accepted = false;
    try {
      const result = await request('PUT', '/notifications', { last_read_at: cutoff, read: true });
      accepted = result.status === 205 || result.status === 202;
    } catch { /* Delivery is uncertain. Read back once and never replay. */ }
    try {
      const remaining = await snapshot(request, accountId, cutoff);
      if (remaining && remaining.id === inbox.id && remaining.login === inbox.login && !remaining.threads.length) {
        return { status: 'observed-read', accepted };
      }
    } catch { /* A failed verification cannot authorize another write. */ }
    return { status: 'unverified', accepted };
  }
  return Object.freeze({ status: 'pending', preview, decide });
}

// The host supplies an authenticated Fetch client pinned to the owner's
// GitHub account. Neither credentials nor endpoint overrides come from the UI.
async function reviewGitHubInbox({ ownerSession, isActive, githubFetch, present, through, expectedCount }) {
  if (typeof githubFetch !== 'function' || typeof present !== 'function') {
    throw new Error('Authenticated client and private confirmation UI required');
  }
  async function request(method, path, body) {
    if (isActive(ownerSession) !== true) throw new Error('Session ended');
    const url = 'https://api.github.com' + path;
    const options = {
      method, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { Accept: 'application/vnd.github+json' },
    };
    if (method === 'PUT') {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const response = await githubFetch(url, options);
    if (response.redirected || response.url !== url) throw new Error('Unexpected GitHub response origin');
    if (method !== 'GET' || response.status !== 200) {
      await response.body?.cancel();
      return { status: response.status };
    }
    const data = await response.json();
    if (Array.isArray(data) && data.length < 100 && /\brel\s*=\s*"?next\b/i.test(response.headers.get('link') || '')) {
      throw new Error('Incomplete notification page');
    }
    return { status: response.status, data };
  }
  const review = await prepareNotificationRead({ request, ownerSession, isActive, through, expectedCount });
  if (review.status !== 'pending') return review;
  // The authenticated UI retains this exact preview binding server-side.
  // Do not interpret a truthy result or free text as an approval.
  const reply = await present(review.preview);
  return review.decide(reply?.session, reply?.preview, reply?.choice);
}

module.exports = { prepareNotificationRead, reviewGitHubInbox };
