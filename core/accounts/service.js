'use strict';

const os = require('node:os');
const { AccountError, freshRef, openStore, requireAccount, requireAlias, requireProvider } = require('./store');
const { createNative } = require('./native');

function findEntry(data, provider, alias) {
  requireProvider(provider);
  requireAlias(alias);
  const entry = data.entries.find(e => e.provider === provider && e.alias === alias);
  requireAccount(entry, 'ACCOUNT_NOT_FOUND');
  return entry;
}

function selectedRef(data, project, provider) {
  return data.projects.find(s => s.project === project && s.provider === provider)?.ref;
}

function row(entry, selected, observation) {
  let status = entry.fingerprint ? 'unchecked' : 'unbound';
  if (observation) {
    status = observation.status;
    if (status === 'observed') {
      status = !entry.fingerprint ? 'unbound' : observation.fingerprint === entry.fingerprint ? 'ready' : 'changed';
    }
  }
  return { provider: entry.provider, alias: entry.alias, ref: entry.ref, selected, status,
    limits: status === 'ready' ? observation.limits || null : null };
}

function requireReady(status) {
  const errors = {
    changed: 'IDENTITY_CHANGED', unbound: 'ACCOUNT_UNBOUND', unavailable: 'PROVIDER_UNAVAILABLE',
    'signed-out': 'SIGNED_OUT',
  };
  requireAccount(status === 'ready', errors[status] || 'IDENTITY_UNKNOWN');
}

function sameEntry(data, old) {
  const current = findEntry(data, old.provider, old.alias);
  requireAccount(current.ref === old.ref && current.fingerprint === old.fingerprint, 'ACCOUNT_CHANGED');
  return current;
}

// Dependency injection is for disposable fixtures only. No CLI setting or
// checked-in file can override the native client or choose a storage root.
function createAccounts({ home = os.userInfo().homedir, native = createNative(home),
  terminal = () => process.stdin.isTTY && process.stdout.isTTY && process.stderr.isTTY } = {}) {
  const open = project => openStore(home, project || process.cwd());
  function listAccounts(project) {
    const store = open(project);
    const data = store.load();
    return data.entries.map(e => row(e, selectedRef(data, store.projectKey, e.provider) === e.ref));
  }

  async function probe(store, entry, includeLimits = false) {
    try { return await native.probe(entry, store.directory(entry), store.project, includeLimits); }
    catch (error) {
      if (error.code === 'MISSING_ACCOUNT_DIRECTORY') return { status: 'unavailable' };
      throw error;
    }
  }

  async function inspectAccounts(project, { provider, alias } = {}) {
    if (provider !== undefined) requireProvider(provider);
    if (alias !== undefined) requireProvider(provider);
    const store = open(project);
    const data = store.load();
    const entries = alias !== undefined ? [findEntry(data, provider, alias)]
      : data.entries.filter(e => !provider || provider === e.provider);
    // Bound process count even when several accounts are enrolled.
    const observed = [];
    for (let i = 0; i < entries.length; i += 3) {
      observed.push(...await Promise.all(entries.slice(i, i + 3).map(e => probe(store, e, true))));
    }
    const after = store.load();
    return entries.map((e, i) => row(sameEntry(after, e),
      selectedRef(after, store.projectKey, e.provider) === e.ref, observed[i]));
  }

  async function selectedAccount(project, provider) {
    requireProvider(provider);
    const store = open(project);
    const data = store.load();
    const ref = selectedRef(data, store.projectKey, provider);
    if (!ref) return null;
    const entry = data.entries.find(e => e.ref === ref);
    const observation = await probe(store, entry);
    const after = store.load();
    requireAccount(selectedRef(after, store.projectKey, provider) === ref, 'ACCOUNT_CHANGED');
    return row(sameEntry(after, entry), true, observation);
  }

  function add(project, provider, alias) {
    requireProvider(provider);
    requireAlias(alias);
    const store = open(project);
    return store.update(data => {
      requireAccount(!data.entries.some(e => e.provider === provider && e.alias === alias), 'DUPLICATE_ALIAS');
      requireAccount(data.entries.length < 48, 'ACCOUNT_STORE_FULL');
      const entry = { provider, alias, ref: freshRef(), fingerprint: null };
      store.directory(entry, true);
      data.entries.push(entry);
      return row(entry, false);
    });
  }

  async function bind(project, provider, alias, { login = false } = {}) {
    requireAccount(terminal(), 'INTERACTIVE_REQUIRED');
    const store = open(project);
    const prior = findEntry(store.load(), provider, alias);
    if (login) await native.interact('login', prior, store.directory(prior), store.project);
    const observation = await probe(store, prior);
    if (!observation.fingerprint) requireReady(observation.status);
    return store.update(data => {
      const entry = sameEntry(data, prior);
      // An existing reference never changes owners. A new alias gets a new
      // ref even when its name is identical to the one that was removed.
      requireAccount(!entry.fingerprint || entry.fingerprint === observation.fingerprint, 'IDENTITY_CHANGED');
      entry.fingerprint = observation.fingerprint;
      return row(entry, selectedRef(data, store.projectKey, provider) === entry.ref, observation);
    });
  }

  async function select(project, provider, alias, { expectedRef } = {}) {
    const store = open(project);
    const before = store.load();
    const entry = findEntry(before, provider, alias);
    requireAccount(!expectedRef || entry.ref === expectedRef, 'ACCOUNT_CHANGED');
    requireAccount(entry.fingerprint, 'ACCOUNT_UNBOUND');
    const observation = await probe(store, entry);
    const account = row(entry, true, observation);
    requireReady(account.status);
    return store.update(data => {
      sameEntry(data, entry);
      requireAccount(selectedRef(data, store.projectKey, provider) === selectedRef(before, store.projectKey, provider),
        'ACCOUNT_CHANGED');
      data.projects = data.projects.filter(s => s.project !== store.projectKey || s.provider !== provider);
      requireAccount(data.projects.length < 4096, 'ACCOUNT_STORE_FULL');
      data.projects.push({ project: store.projectKey, provider, ref: entry.ref });
      return account;
    });
  }

  function clear(project, provider) {
    requireProvider(provider);
    const store = open(project);
    return store.update(data => {
      data.projects = data.projects.filter(s => s.project !== store.projectKey || s.provider !== provider);
      return { provider, selected: false };
    });
  }

  async function launchAccount(project, provider, { expectedRef, beforeLaunch } = {}) {
    requireProvider(provider);
    requireAccount(provider !== 'github', 'GITHUB_NATIVE_ONLY');
    requireAccount(terminal(), 'INTERACTIVE_REQUIRED');
    const store = open(project);
    requireAccount(expectedRef && selectedRef(store.load(), store.projectKey, provider) === expectedRef, 'ACCOUNT_CHANGED');
    const account = await selectedAccount(store.project, provider);
    requireAccount(account?.ref === expectedRef, 'ACCOUNT_CHANGED');
    requireReady(account.status);
    const current = store.load();
    requireAccount(selectedRef(current, store.projectKey, provider) === expectedRef, 'ACCOUNT_CHANGED');
    const entry = findEntry(current, provider, account.alias);
    requireAccount(entry.ref === expectedRef, 'ACCOUNT_CHANGED');
    // A checkpoint may have changed while the provider was being probed.
    // Recheck synchronously at the final boundary before invoking the CLI.
    if (beforeLaunch) beforeLaunch();
    await native.interact('launch', entry, store.directory(entry), store.project);
    return { provider, alias: entry.alias, completed: true };
  }

  async function interact(project, action, provider, alias) {
    requireProvider(provider);
    requireAccount(['launch', 'logout'].includes(action), 'INVALID_ACTION');
    requireAccount(provider !== 'github', 'GITHUB_NATIVE_ONLY');
    requireAccount(terminal(), 'INTERACTIVE_REQUIRED');
    const store = open(project);
    if (action === 'launch') {
      const expectedRef = selectedRef(store.load(), store.projectKey, provider);
      requireAccount(expectedRef, 'NO_SELECTION');
      return launchAccount(store.project, provider, { expectedRef });
    }
    const entry = findEntry(store.load(), provider, alias);
    await native.interact('logout', entry, store.directory(entry), store.project);
    return { provider, alias: entry.alias, completed: true };
  }

  function remove(project, provider, alias) {
    const store = open(project);
    return store.update(data => {
      const entry = findEntry(data, provider, alias);
      requireAccount(!data.projects.some(s => s.ref === entry.ref), 'ACCOUNT_IN_USE');
      data.entries = data.entries.filter(e => e.ref !== entry.ref);
      return { provider, alias, ref: entry.ref, removed: true };
    });
  }
  return { listAccounts, inspectAccounts, selectedAccount, launchAccount, add, bind, select, clear, interact, remove };
}

module.exports = { createAccounts, AccountError };
