'use strict';

const accounts = require('../accounts');
const { check, count, digest, exact, iso, journal, sha, slug } = require('./store');
const { hashFile } = require('./trials');
const { workspace } = require('./workspace');

const PROVIDERS = ['codex', 'claude'];
const STEPS = ['investigate', 'implement', 'verify', 'review', 'finish'];
const HEALTH = ['ready', 'unknown', 'changed', 'unavailable', 'signed-out', 'unbound', 'unchecked'];
const ref = r => typeof r === 'string' && /^acct_[a-f0-9]{32}$/.test(r);
const initial = () => ({ schema: 1, revision: 0, jobs: [], checks: [] });
const ready = row => row && row.status === 'ready';

function validHealth(h) {
  const l = h?.limits;
  return exact(h, ['ref', 'at', 'status', 'limits', 'shared']) && typeof h.shared === 'boolean' &&
    ref(h.ref) && iso(h.at) && HEALTH.includes(h.status) &&
    (l === null || (h.status === 'ready' && exact(l, ['used_percent', 'window_minutes', 'resets_at']) &&
    Number.isFinite(l.used_percent) && l.used_percent >= 0 && l.used_percent <= 100 &&
    (l.window_minutes === null || count(l.window_minutes, 525600)) && (l.resets_at === null || iso(l.resets_at))));
}

function validJob(j) {
  return exact(j, ['id', 'provider', 'owner', 'github', 'next', 'at', 'head', 'changed', 'fingerprint',
    'effect', 'evidence', 'transfers', 'closed']) && slug(j.id) && PROVIDERS.includes(j.provider) &&
    ref(j.owner) && (j.github === null || ref(j.github)) &&
    (j.effect === 'pending' ? j.next === 'reconcile' : STEPS.includes(j.next)) && iso(j.at) &&
    typeof j.head === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(j.head) &&
    count(j.changed, 1024) && sha(j.fingerprint) && count(j.transfers, 100000) && typeof j.closed === 'boolean' &&
    ['none', 'pending', 'applied', 'absent'].includes(j.effect) && !(j.closed && j.effect === 'pending') &&
    (['applied', 'absent'].includes(j.effect) ? sha(j.evidence) : j.evidence === null);
}

function validate(s) {
  return exact(s, ['schema', 'revision', 'jobs', 'checks']) && s.schema === 1 &&
    count(s.revision, Number.MAX_SAFE_INTEGER) && Array.isArray(s.jobs) && s.jobs.length <= 1000 &&
    s.jobs.every(validJob) && new Set(s.jobs.map(j => j.id)).size === s.jobs.length &&
    Array.isArray(s.checks) && s.checks.length <= 128 && s.checks.every(validHealth);
}

function projectJob(job, entries) {
  const { id, provider, next, at, head, changed, effect, transfers, closed } = job;
  const owner = entries.find(r => r.ref === job.owner && r.provider === provider);
  const actor = entries.find(r => r.ref === job.github && r.provider === 'github');
  const aligned = !!owner?.selected && (!job.github || !!actor?.selected);
  return { id, provider, alias: owner?.alias ?? null, github: job.github ? actor?.alias ?? 'removed' : null,
    aligned, head, changed, next, at, effect, transfers, closed,
    status: closed ? 'closed' : effect === 'pending' ? 'reconcile' : !aligned ? 'selection changed' : 'check before resume' };
}

// A manually reviewable, pasteable note. Never include aliases, file names,
// raw provider output, a prompt from the repository or an approval token.
function brief(j) {
  return [
    'Checkpoint ' + j.id + ' · ' + j.at,
    'Recorded commit ' + j.head + ' · ' + j.changed + ' changed files.',
    'Next step · ' + j.next + '. External action · ' + j.effect + '.',
    j.effect === 'pending' ? 'Stop. Inspect the destination before continuing. Never repeat an uncertain action.'
      : 'Review the checkout and verify the result independently. No approval transfers with this note.',
  ].join('\n');
}

function createWork({ project, home, api = accounts, inspect = workspace, now = Date.now }) {
  const db = journal({ name: 'work', project, home, initial, validate });
  const list = () => api.listAccounts(db.root);
  const time = () => new Date(now()).toISOString();

  function summary() {
    const entries = list();
    const data = db.load();
    const profiles = entries.flatMap(e => {
      const cached = data.checks.find(c => c.ref === e.ref);
      const age = cached ? now() - Date.parse(cached.at) : -1;
      const fresh = age >= 0 && age < 15 * 60000;
      if (!e.selected && !(fresh && cached.shared)) return [];
      return [{ provider: e.provider, alias: e.alias, selected: e.selected, status: fresh ? cached.status : 'unchecked',
        at: cached?.at ?? null, limits: fresh ? cached.limits : null }];
    });
    return { schema: 1, demo: false, selections: profiles.filter(p => p.selected), profiles,
      jobs: data.jobs.map(job => projectJob(job, entries)).reverse() };
  }

  async function health(all) {
    const data = db.load();
    const selected = list().filter(e => all || e.selected);
    const checks = [];
    const rows = all ? await api.inspectAccounts(db.root) : (await Promise.all(
      selected.map(({ provider, alias }) => api.inspectAccounts(db.root, { provider, alias })))).flat();
    for (const { ref: expected, selected: wasSelected } of selected) {
      const result = rows.find(e => e.ref === expected && e.selected === wasSelected);
      check(result, 'ACCOUNT_CHANGED');
      checks.push({ ref: expected, at: time(), status: result.status, limits: result.limits, shared: !!all });
    }
    data.checks = checks;
    db.save(data);
    return summary();
  }

  async function identities(provider, github) {
    check(PROVIDERS.includes(provider), 'INVALID_PROVIDER');
    const owner = await api.selectedAccount(db.root, provider);
    check(owner, 'SELECT_PROFILE');
    check(ready(owner), 'OWNER_UNVERIFIED');
    const actor = github ? await api.selectedAccount(db.root, 'github') : null;
    check(!github || ready(actor), 'GITHUB_UNVERIFIED');
    return { provider, owner: owner.ref, github: actor?.ref ?? null };
  }

  function guard(data, job, requireSameTree = true) {
    check(db.load().revision === data.revision, 'STALE_STATE');
    check(projectJob(job, list()).aligned, 'ACCOUNT_CHANGED');
    if (requireSameTree) check(inspect(db.root).fingerprint === job.fingerprint, 'WORKSPACE_CHANGED');
  }

  async function start({ id, provider, github, next }) {
    const data = db.load();
    check(slug(id) && STEPS.includes(next), 'INVALID_ARGUMENTS');
    check(!data.jobs.some(j => j.id === id), 'DUPLICATE_ID');
    const pins = await identities(provider, github);
    const job = { id, ...pins, next, ...inspect(db.root), effect: 'none', evidence: null,
      closed: false, transfers: 0, at: time() };
    guard(data, job, false);
    data.jobs.push(job);
    db.save(data);
    return projectJob(job, list());
  }

  async function operate(action, opts) {
    const { id, next, pending, resolution, evidence, launch, to, github, confirm, reviewChanges } = opts;
    const data = db.load();
    const job = data.jobs.find(j => j.id === id);
    check(job && !job.closed, 'NO_ACTIVE_JOB');
    if (action === 'brief') return { markdown: brief(job) };
    if (action === 'reconcile') {
      // A local operator attestation with evidence, never an automatic
      // inference from a timeout. This action cannot send or repeat anything.
      check(job.effect === 'pending' && ['applied', 'absent'].includes(resolution) && evidence, 'NEED_EVIDENCE');
      job.evidence = hashFile(evidence);
      job.effect = resolution;
      job.next = 'review';
    } else {
      check(job.effect !== 'pending', 'EFFECT_PENDING');
      if (action === 'handoff') return handoff(data, job, { to, github, confirm, reviewChanges });
      const pins = await identities(job.provider, !!job.github);
      check(pins.owner === job.owner && pins.github === job.github, 'ACCOUNT_CHANGED');
      guard(data, job, action !== 'save');
      if (action === 'resume') {
        const result = { ...projectJob(job, list()), verified: true, status: 'checked', launched: false };
        if (launch) {
          if (opts.preview) opts.preview(brief(job));
          await api.launchAccount(db.root, job.provider, { expectedRef: job.owner, beforeLaunch: () => guard(data, job) });
          result.launched = true;
        }
        return result;
      }
      if (action === 'save') {
        check(STEPS.includes(next), 'INVALID_ARGUMENTS');
        Object.assign(job, inspect(db.root), { next });
        if (pending) Object.assign(job, { effect: 'pending', evidence: null, next: 'reconcile' });
      } else if (action === 'finish') {
        job.closed = true;
        job.next = 'finish';
      } else check(false, 'INVALID_ARGUMENTS');
    }
    job.at = time();
    db.save(data);
    return projectJob(job, list());
  }

  async function handoff(data, job, { to, github, confirm, reviewChanges }) {
    const pins = await identities(to, github || !!job.github);
    check(github || job.github === pins.github, 'ACTOR_CHANGE_REQUIRED');
    check(pins.owner !== job.owner || pins.github !== job.github, 'SAME_PROFILE');
    // Recover an interrupted dirty checkout even if the original account
    // expired. Bind confirmation to the exact changed bytes the owner saw.
    const tree = reviewChanges ? inspect(db.root) : null;
    const proposed = { ...job, ...tree, ...pins, next: 'review', transfers: job.transfers + 1 };
    guard(data, proposed);
    const entries = list();
    const from = projectJob(job, entries);
    const destination = projectJob(proposed, entries);
    // Valid only for this project, revision, workspace and explicit destination.
    // The token confirms a preview. It grants no execution privileges.
    const token = digest(JSON.stringify([db.key, data.revision, job, tree, pins, from, destination])).slice(0, 20);
    const changed = job.fingerprint !== proposed.fingerprint;
    if (!confirm) return { preview: true, from, destination, changed, confirm: token };
    check(confirm === token, 'STALE_PREVIEW');
    Object.assign(job, proposed, { at: time() });
    db.save(data);
    return { preview: false, from, destination: projectJob(job, entries), changed };
  }

  async function run(action, opts = {}) {
    if (action === 'list') return summary();
    if (action === 'check') return health(opts.all);
    if (action === 'start') return start(opts);
    check(slug(opts.id), 'INVALID_ARGUMENTS');
    return action === 'handoff' || action === 'finish' || (action === 'resume' && opts.launch)
      ? db.exclusive(opts.id, () => operate(action, opts)) : operate(action, opts);
  }
  return { run, summary };
}

module.exports = { createWork };
