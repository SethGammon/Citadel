'use strict';

// Only aliases, opaque references and blinded identity/project digests live here.
// Provider files live in separate directories. Citadel never opens them.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PROVIDERS = Object.freeze(['codex', 'claude', 'github']);
const digest = (...fields) => crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex');
const freshRef = () => 'acct_' + crypto.randomBytes(16).toString('hex');
const hashPattern = /^[a-f0-9]{64}$/;
const refPattern = /^acct_[a-f0-9]{32}$/;
const maxBytes = 1024 * 1024;

class AccountError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function requireAccount(ok, code = 'INVALID_ACCOUNT_STORE') {
  if (!ok) throw new AccountError(code);
}

function requireProvider(provider) {
  requireAccount(PROVIDERS.includes(provider), 'INVALID_PROVIDER');
}

function requireAlias(alias) {
  requireAccount(typeof alias === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(alias)
    && !/^(sk-|github-|gh[pousr]-)/.test(alias), 'INVALID_ALIAS');
}

function fields(obj, keys) {
  return obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
}

function validate(store) {
  requireAccount(fields(store, ['schema', 'entries', 'projects']) && store.schema === 1
    && Array.isArray(store.entries) && store.entries.length <= 48
    && Array.isArray(store.projects) && store.projects.length <= 4096);
  const refs = new Map();
  const aliases = new Set();
  for (const entry of store.entries) {
    requireAccount(fields(entry, ['alias', 'provider', 'ref', 'fingerprint']));
    requireProvider(entry.provider);
    requireAlias(entry.alias);
    const key = entry.provider + ':' + entry.alias;
    requireAccount(typeof entry.ref === 'string' && refPattern.test(entry.ref) && !refs.has(entry.ref)
      && !aliases.has(key) && (entry.fingerprint === null
        || (typeof entry.fingerprint === 'string' && hashPattern.test(entry.fingerprint))));
    refs.set(entry.ref, entry);
    aliases.add(key);
  }
  const selections = new Set();
  for (const item of store.projects) {
    requireAccount(fields(item, ['project', 'provider', 'ref'])
      && typeof item.project === 'string' && hashPattern.test(item.project)
      && typeof item.ref === 'string' && refs.get(item.ref)?.provider === item.provider
      && Boolean(refs.get(item.ref)?.fingerprint));
    const key = item.project + ':' + item.provider;
    requireAccount(!selections.has(key));
    selections.add(key);
  }
  return store;
}

function inside(root, target) {
  const relative = path.relative(root, target);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}

function stat(file) {
  try { return fs.lstatSync(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

function privateNode(info) {
  if (process.platform !== 'win32') {
    requireAccount(info.uid === process.getuid() && (info.mode & 0o077) === 0, 'UNSAFE_ACCOUNT_STORE');
  }
}

function privateDirectory(dir, create) {
  let info = stat(dir);
  if (!info && create) {
    try { fs.mkdirSync(dir, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    info = stat(dir);
  }
  if (!info) return false;
  requireAccount(info.isDirectory() && !info.isSymbolicLink()
    && !path.relative(dir, fs.realpathSync(dir)), 'UNSAFE_ACCOUNT_STORE');
  privateNode(info);
  return true;
}

function openStore(home, projectRoot) {
  let project;
  try {
    project = fs.realpathSync.native(projectRoot);
    requireAccount(fs.statSync(project).isDirectory(), 'INVALID_PROJECT');
  } catch { throw new AccountError('INVALID_PROJECT'); }
  const root = path.join(fs.realpathSync.native(home), '.citadel-accounts');
  requireAccount(!inside(project, root) && !inside(root, project), 'UNSAFE_ACCOUNT_STORE');
  const registry = path.join(root, 'profiles.json');
  const instances = path.join(root, 'instances');
  const projectKey = digest('citadel-project-v1', process.platform === 'win32' ? project.toLowerCase() : project);
  function load() {
    const empty = { schema: 1, entries: [], projects: [] };
    if (!privateDirectory(root, false)) return empty;
    const info = stat(registry);
    if (!info) return empty;
    requireAccount(info.isFile() && !info.isSymbolicLink() && info.nlink === 1
      && info.size <= maxBytes, 'UNSAFE_ACCOUNT_STORE');
    privateNode(info);
    const fd = fs.openSync(registry, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    try {
      const opened = fs.fstatSync(fd);
      requireAccount(opened.dev === info.dev && opened.ino === info.ino
        && opened.size <= maxBytes && opened.nlink === 1, 'UNSAFE_ACCOUNT_STORE');
      let input;
      try { input = JSON.parse(fs.readFileSync(fd, 'utf8')); }
      catch { throw new AccountError('INVALID_ACCOUNT_STORE'); }
      return validate(input);
    } finally { fs.closeSync(fd); }
  }

  // Serialize the short metadata transaction only. No provider is called under this lock.
  function update(change) {
    privateDirectory(root, true);
    const lock = path.join(root, '.updating');
    try { fs.mkdirSync(lock, { mode: 0o700 }); }
    catch (error) {
      if (error.code === 'EEXIST') throw new AccountError('ACCOUNT_STORE_BUSY');
      throw error;
    }
    const tmp = path.join(root, crypto.randomUUID() + '.tmp');
    let created = false;
    try {
      const data = load();
      const result = change(data);
      const content = JSON.stringify(validate(data)) + '\n';
      requireAccount(Buffer.byteLength(content) <= maxBytes, 'ACCOUNT_STORE_FULL');
      fs.writeFileSync(tmp, content, { encoding: 'utf8', mode: 0o600, flag: 'wx', flush: true });
      created = true;
      fs.renameSync(tmp, registry);
      created = false;
      return result;
    } finally {
      try { if (created) fs.unlinkSync(tmp); }
      finally { fs.rmdirSync(lock); }
    }
  }

  function directory(entry, create = false) {
    requireAccount(typeof entry.ref === 'string' && refPattern.test(entry.ref));
    if (entry.provider === 'github') return root;
    requireAccount(privateDirectory(root, false) && privateDirectory(instances, create), 'MISSING_ACCOUNT_DIRECTORY');
    const dir = path.join(instances, entry.ref);
    if (create) requireAccount(!stat(dir), 'UNSAFE_ACCOUNT_STORE');
    requireAccount(privateDirectory(dir, create), 'MISSING_ACCOUNT_DIRECTORY');
    return dir;
  }
  return { project, projectKey, load, update, directory };
}

module.exports = { AccountError, PROVIDERS, digest, freshRef, inside, openStore, requireAccount, requireAlias, requireProvider };
