'use strict';

// Fake transport only. No network, shell or credentials.
const { prepareNotificationRead, terminalHandoff } = require('../core/hooks/decision-guidance');
const { detectExternalAction, readExternalActionPolicy } = require('../core/policy/external-actions');

function check(ok, label) {
  if (!ok) throw new Error(label);
}
const cutoff = '2026-01-01T12:00:00Z';
const later = '2026-01-01T12:00:01Z';
const thread = (id, reason = 'ci_activity', type = 'CheckSuite') => ({
  id: String(id), updated_at: cutoff, unread: true, reason,
  subject: { type }, repository: { full_name: 'example/project' },
});

function fixture() {
  const session = { githubUserId: 10 };
  const f = {
    session, active: true, time: Date.parse(cutoff) + 10000, writes: [],
    user: { id: 10, login: 'owner' }, rows: [thread(1)], mode: 'ok',
  };
  const request = async (method, path, body) => {
    if (method === 'GET') {
      if (f.mode === 'verify-error' && f.writes.length) throw new Error('offline');
      if (path === '/user') return { status: 200, data: { ...f.user } };
      const match = /^\/notifications\?all=false&per_page=100&page=(\d+)$/.exec(path);
      check(match, 'unexpected read');
      const start = (Number(match[1]) - 1) * 100;
      return { status: 200, data: f.rows.slice(start, start + 100) };
    }
    f.writes.push({ method, path, body });
    if (f.mode === 'timeout') throw new Error('timeout');
    if (f.mode === 'queue') return { status: 202 };
    f.rows = f.rows.filter(row => row.updated_at > body.last_read_at);
    if (f.mode === 'lost') throw new Error('lost reply');
    return { status: 205 };
  };
  f.prepare = () => prepareNotificationRead({
    request, ownerSession: session, now: () => f.time, isActive: s => f.active && s === session,
  });
  return f;
}

async function main() {
  for (const [update, status] of [
    [g => { g.rows = []; }, 'empty'],
    [g => { g.user.id++; }, 'wrong-account'],
    [g => { g.time = Date.parse(cutoff); }, 'unstable'],
  ]) {
    const g = fixture();
    update(g);
    const response = await g.prepare();
    check(response.status === status && !response.decide && !g.writes.length, status);
  }
  const f = fixture();
  f.rows = Array.from({ length: 126 }, (_, i) => thread(i + 1));
  f.rows.push(thread(127, 'subscribed', 'Release'), thread(128, 'subscribed', 'PullRequest'));
  const p = await f.prepare();
  check(!f.writes.length && p.preview.inbox.threads.length === 128, 'preview must cover both pages');
  check(Object.isFrozen(p.preview.inbox.threads[0]) && Object.isFrozen(p.preview.inbox.threads), 'mutable review');
  f.rows.reverse();
  f.rows.unshift({ ...thread(129, 'mention', 'Issue'), updated_at: later });
  const approve = () => p.decide(f.session, p.preview, 'approve');
  const [first, second] = await Promise.all([approve(), approve()]);
  check(first.status === 'observed-read' && first.accepted && second.status === 'consumed', 'racing decisions');
  check(JSON.stringify(f.writes) === JSON.stringify([
    { method: 'PUT', path: '/notifications', body: { last_read_at: cutoff, read: true } },
  ]), 'unexpected effects');
  check(f.rows.length === 1 && f.rows[0].id === '129', 'later mention lost');

  for (const [reason, type] of [['mention', 'PullRequest'], ['review_requested', 'PullRequest'],
    ['subscribed', 'RepositoryAdvisory'], ['security_alert', 'Issue'], ['other', 'CheckSuite']]) {
    const g = fixture();
    g.rows.push(thread(2, reason, type));
    const x = await g.prepare();
    check(x.status === 'protected' && !x.decide && !g.writes.length, 'unsafe preview ' + reason);
  }
  for (const mutate of [
    g => { g.session.githubUserId++; }, g => { g.user.id++; }, g => { g.user.login = 'another'; },
    g => { g.rows[0].id = '9'; }, g => { g.rows[0].reason = 'mention'; },
    g => { g.rows[0].updated_at = later; }, g => { g.rows[0].repository.full_name = 'other/project'; },
    g => { g.rows.push(thread(2, 'subscribed', 'RepositoryAdvisory')); },
    g => { g.time += 300000; }, g => { g.time -= 100; }, g => { g.active = false; },
  ]) {
    const g = fixture();
    const x = await g.prepare();
    mutate(g);
    const result = await x.decide(g.session, x.preview, 'approve');
    check(['denied', 'stale'].includes(result.status) && !g.writes.length, 'stale decision');
  }
  for (const bad of ['copy', 'session', 'yes', 'cancel', 'previous']) {
    const g = fixture();
    const x = await g.prepare();
    const target = bad === 'copy' ? { ...x.preview } : bad === 'previous' ? (await g.prepare()).preview : x.preview;
    const result = await x.decide(bad === 'session' ? {} : g.session, target,
      bad === 'yes' || bad === 'cancel' ? bad : 'approve');
    check(result.status === 'denied' && !g.writes.length, 'invalid approval ' + bad);
  }
  for (const mode of ['timeout', 'queue', 'lost', 'verify-error']) {
    const g = fixture();
    g.mode = mode;
    const x = await g.prepare();
    const result = await x.decide(g.session, x.preview, 'approve');
    check(result.status === (mode === 'lost' ? 'observed-read' : 'unverified'), 'verification ' + mode);
    check((await x.decide(g.session, x.preview, 'approve')).status === 'consumed' && g.writes.length === 1, 'replay');
  }
  for (const row of [thread(1), { ...thread(2), updated_at: 'yesterday' }, { ...thread(3), unread: false }]) {
    const g = fixture();
    g.rows.push(row);
    let rejected = false;
    try { await g.prepare(); } catch { rejected = true; }
    check(rejected && !g.writes.length, 'invalid page');
  }
  const policy = readExternalActionPolicy({});
  for (const command of ['gh api --method PUT notifications', 'gh api --method PATCH repos/example/project',
    'gh pr merge 42', 'gh issue delete 7', 'gh release create v1']) {
    const action = detectExternalAction(command, policy);
    check(action.tier === 'hard', 'shell protections changed');
    const { data } = terminalHandoff(action.label);
    check(data.retry === false && data.chat_approval === false, 'unexpected fallback');
  }
  console.log('Scoped notification review tests passed.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
