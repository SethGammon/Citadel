'use strict';

// Both journals are PRIVATE to this user and checkout. An untrusted checkout
// must not be able to supply a pinned account, pending action or past verdict.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { acquireSubmitLock, releaseSubmitLock, fixedProjectRoot } = require('../operations/intents');
const { inside } = require('../accounts/store');

const MAX_STATE = 8 * 1024 * 1024;
const digest = value => createHash('sha256').update(value).digest('hex');
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(key => Object.hasOwn(obj, key));
const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value;
const slug = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value)
  && !/^(sk-|github-pat-|gh[pousr]-)/.test(value);
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

class ProgressError extends Error {
  constructor(code) { super(code); this.code = code; }
}
function check(ok, code = 'INVALID_STATE') {
  if (!ok) throw new ProgressError(code);
}

function stat(file) {
  try { return fs.lstatSync(file); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
}

function privateMode(info) {
  if (process.platform !== 'win32') {
    check(info.uid === process.getuid() && (info.mode & 0o077) === 0, 'UNSAFE_STORE');
  }
}

function directory(dir, create) {
  let info = stat(dir);
  if (!info && create) {
    try { fs.mkdirSync(dir, { mode: 0o700 }); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    info = stat(dir);
  }
  if (!info) return false;
  check(info.isDirectory() && !info.isSymbolicLink() &&
    !path.relative(dir, fs.realpathSync(dir)), 'UNSAFE_STORE');
  privateMode(info);
  return true;
}

// Also used for operator-supplied golden files. No streams, special files,
// links, unconstrained reads or persisted filenames.
function readBytes(file, max, owned = false) {
  const info = stat(file);
  const code = owned ? 'UNSAFE_STORE' : 'INVALID_ARTIFACT';
  check(info?.isFile() && !info.isSymbolicLink() && info.size <= max && info.nlink === 1, code);
  if (owned) privateMode(info);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const opened = fs.fstatSync(fd);
    check(opened.dev === info.dev && opened.ino === info.ino && opened.isFile() &&
      opened.size === info.size && opened.nlink === 1, code);
    const bytes = Buffer.alloc(opened.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = fs.readSync(fd, bytes, size, bytes.length - size, null);
      if (!n) break;
      size += n;
    }
    check(size === opened.size && fs.fstatSync(fd).mtimeMs === opened.mtimeMs, code);
    return bytes.subarray(0, size);
  } finally { fs.closeSync(fd); }
}

function journal({ project, home = os.userInfo().homedir, name, initial, validate }) {
  check(['work', 'progress'].includes(name));
  const root = fs.realpathSync.native(fixedProjectRoot(project));
  const base = path.join(fs.realpathSync.native(home), '.citadel-progress');
  check(!inside(root, base) && !inside(base, root), 'UNSAFE_STORE');
  const key = digest(process.platform === 'win32' ? root.toLowerCase() : root);
  const dir = path.join(base, key);
  const file = path.join(dir, name + '.json');
  const ensure = create => directory(base, create) && directory(dir, create);
  function load() {
    if (!ensure(false) || !stat(file)) return initial();
    const bytes = readBytes(file, MAX_STATE, true);
    let data;
    try { data = JSON.parse(bytes.toString('utf8')); }
    catch { throw new ProgressError('INVALID_STATE'); }
    check(validate(data));
    return data;
  }

  // No network, interactive prompt or provider process under this lock.
  // The revision checked here is the one read *before* any probe.
  function save(state) {
    check(validate(state));
    const next = { ...state, revision: state.revision + 1 };
    check(validate(next));
    const bytes = JSON.stringify(next) + '\n';
    check(Buffer.byteLength(bytes) <= MAX_STATE, 'STORE_FULL');
    ensure(true);
    const lock = acquireSubmitLock(dir);
    check(lock, 'STORE_BUSY');
    const tmp = path.join(dir, randomUUID() + '.tmp');
    let created = false;
    try {
      check(load().revision === state.revision, 'STALE_STATE');
      fs.writeFileSync(tmp, bytes, { mode: 0o600, flag: 'wx', flush: true });
      created = true;
      fs.renameSync(tmp, file);
      created = false;
      state.revision = next.revision;
    } finally {
      try { if (created) fs.unlinkSync(tmp); }
      finally { releaseSubmitLock(lock); }
    }
  }
  async function exclusive(id, action) {
    check(slug(id));
    ensure(true);
    const scope = path.join(dir, 'session-' + id);
    directory(scope, true);
    const lock = acquireSubmitLock(scope);
    check(lock, 'SESSION_BUSY');
    try { return await action(); }
    finally { releaseSubmitLock(lock); }
  }
  return { load, save, exclusive, root, key };
}

module.exports = { ProgressError, check, count, digest, exact, iso, journal, readBytes, sha, slug };
