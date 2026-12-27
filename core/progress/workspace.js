'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextDecoder } = require('node:util');
const { safeEnvironment } = require('../runtime/environment');
const { inside } = require('../accounts/store');
const { ProgressError, check, digest, readBytes } = require('./store');

function gitBinary(root, env) {
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    if (!path.isAbsolute(dir) || inside(root, dir) || /[\\/]node_modules[\\/]\.bin([\\/]|$)/i.test(dir)) continue;
    try {
      const file = fs.realpathSync.native(path.join(dir, process.platform === 'win32' ? 'git.exe' : 'git'));
      if (inside(root, file) || !fs.statSync(file).isFile()) continue;
      fs.accessSync(file, fs.constants.X_OK);
      return file;
    } catch { /* Try the next directory on the user's PATH. */ }
  }
  throw new ProgressError('GIT_UNAVAILABLE');
}

// Only explicit terminal checkpoint operations run Git. A normal dashboard
// refresh or status read must never run a tool inside a checkout.
function workspace(project) {
  // Git for Windows expands 8.3 names in --show-toplevel. Compare both
  // physical directories, even when the caller inherited a short TEMP.
  const root = fs.realpathSync.native(project);
  const env = { ...safeEnvironment([]), GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' };
  const git = gitBinary(root, env);
  function run(...args) {
    const result = spawnSync(git, ['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', ...args], {
      cwd: root, env, shell: false, windowsHide: true, maxBuffer: 8 * 1024 * 1024, timeout: 20000,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    check(result.status === 0 && !result.error, 'GIT_UNAVAILABLE');
    return result.stdout;
  }
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const rev = () => utf8.decode(run('rev-parse', '--verify', 'HEAD^{commit}')).trim();
  const top = utf8.decode(run('rev-parse', '--show-toplevel')).replace(/\r?\n$/, '');
  check(!path.relative(root, fs.realpathSync.native(top)), 'GIT_ROOT_REQUIRED');
  const head = rev();
  const branch = digest(run('rev-parse', '--abbrev-ref', 'HEAD'));
  const index = digest(run('ls-files', '--stage', '-z'));
  const status = utf8.decode(run('status', '--porcelain=v1', '--untracked-files=all', '--no-renames',
    '--ignore-submodules=none', '-z')).split('\0').filter(Boolean);
  check(status.length <= 1024, 'LARGE_WORKTREE');
  let left = 64 * 1024 * 1024;
  const changes = status.map(line => {
    const file = path.resolve(root, line.slice(3));
    check(line.length > 3 && line[2] === ' ' && inside(root, file) && file !== root, 'UNSAFE_WORKTREE');
    let info;
    try { info = fs.lstatSync(file); }
    catch (error) {
      if (error.code === 'ENOENT' && line.slice(0, 2).includes('D')) return [line, null];
      throw new ProgressError('UNSAFE_WORKTREE');
    }
    check(!info.isSymbolicLink() && info.isFile() && !path.relative(file, fs.realpathSync(file)), 'UNSAFE_WORKTREE');
    left -= info.size;
    check(left >= 0, 'LARGE_WORKTREE');
    return [line, info.mode, digest(readBytes(file, info.size))];
  });
  check(head === rev(), 'WORKSPACE_CHANGED');
  return { head, changed: changes.length, fingerprint: digest(JSON.stringify([head, branch, index, changes])) };
}

module.exports = { workspace };
