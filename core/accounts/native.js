'use strict';

// The auth CLI owns sign-in. Only these fixed commands can run. Native output
// from probes is never printed, logged, sent through errors or stored on disk.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { safeEnvironment } = require('../runtime/environment');
const { findOnPath, platformInvocation } = require('../forks/launcher');
const { AccountError, digest, inside, requireAccount, requireProvider } = require('./store');

const PROBES = Object.freeze({
  codex: ['app-server'],
  claude: ['auth', 'status'],
  github: ['api', '--hostname', 'github.com', 'user', '--jq', '.id'],
});
const LIMIT = 1024 * 1024;
const unknown = () => ({ status: 'unknown' });
const stamp = value => typeof value === 'string' && value.trim().length > 0
  && value.length <= 512 && !/[\x00-\x1f\x7f]/.test(value);

function observed(entry, parts, limits = null) {
  return { status: 'observed', fingerprint: digest('citadel-native-v1', entry.ref, entry.provider, ...parts), limits };
}

function parseCli(entry, output, code, directory) {
  if (entry.provider === 'github') {
    const id = output.trim();
    return code === 0 && /^[1-9][0-9]{0,19}$/.test(id)
      ? observed(entry, ['github.com', id]) : unknown();
  }
  let auth;
  try { auth = JSON.parse(output); } catch { return unknown(); }
  if (auth?.loggedIn === false && code === 1) return { status: 'signed-out' };
  if (code !== 0 || auth?.loggedIn !== true || auth.authMethod !== 'claude.ai' || !stamp(auth.email)) {
    return unknown();
  }
  // Older clients cannot positively attest the selected config directory.
  if (!stamp(auth.configDirectory) || !path.isAbsolute(auth.configDirectory)
    || path.relative(auth.configDirectory, directory)) return unknown();
  if (auth.orgId != null && !stamp(auth.orgId)) return unknown();
  return observed(entry, [auth.email.trim().toLowerCase(), auth.orgId ?? null]);
}

function parseCodex(entry, value) {
  const account = value?.account;
  if (account === null && value.requiresOpenaiAuth === true) return { status: 'signed-out' };
  if (value?.requiresOpenaiAuth !== true || account?.type !== 'chatgpt' || !stamp(account.email)) return unknown();
  for (const id of [account.accountId, account.workspaceId]) {
    if (id != null && !stamp(id)) return unknown();
  }
  return observed(entry, [account.email.trim().toLowerCase(), account.accountId ?? null, account.workspaceId ?? null]);
}

function parseLimits(result) {
  const bucket = result?.rateLimitsByLimitId?.codex || result?.rateLimits;
  if (!bucket || (bucket.limitId != null && bucket.limitId !== 'codex')) return null;
  const p = bucket.primary;
  if (!p || !Number.isFinite(p.usedPercent) || p.usedPercent < 0 || p.usedPercent > 100) return null;
  const minutes = p.windowDurationMins;
  const resets = p.resetsAt;
  return {
    used_percent: p.usedPercent,
    window_minutes: Number.isSafeInteger(minutes) && minutes > 0 && minutes <= 525600 ? minutes : null,
    resets_at: Number.isSafeInteger(resets) && resets > 0 && resets < 253402300800
      ? new Date(resets * 1000).toISOString() : null,
  };
}

function trustedPath(target, project) {
  if (!path.isAbsolute(target) || /[\r\n\0]/.test(target)) return false;
  try {
    const real = fs.realpathSync.native(target);
    const cwd = fs.realpathSync.native(process.cwd());
    return !inside(project, real) && !inside(project, path.resolve(target))
      && !inside(cwd, real) && !inside(cwd, path.resolve(target))
      && !/[\\/]node_modules[\\/]\.bin(?:[\\/]|$)/i.test(target);
  } catch { return false; }
}

function cliEnvironment(home, source, entry, directory, project) {
  const env = safeEnvironment(['TERM_PROGRAM', 'COLORTERM', 'DISPLAY', 'XDG_RUNTIME_DIR',
    'DBUS_SESSION_BUS_ADDRESS', 'XAUTHORITY', 'WAYLAND_DISPLAY'], source);
  // Keep the provider's OS keychain under the user's home. Only the native
  // configuration directory changes. No token, model URL or extra launch flags.
  env.HOME = home;
  if (process.platform === 'win32') env.USERPROFILE = home;
  for (const key of ['APPDATA', 'LOCALAPPDATA', 'TMP', 'TEMP']) {
    if (env[key] && !trustedPath(env[key], project)) delete env[key];
  }
  const paths = String(env.PATH || env.Path || '').split(path.delimiter)
    .filter(d => d && trustedPath(d, project));
  delete env.Path;
  env.PATH = paths.join(path.delimiter);
  if (entry.provider === 'codex') env.CODEX_HOME = directory;
  if (entry.provider === 'claude') env.CLAUDE_CONFIG_DIR = directory;
  if (entry.provider === 'github') {
    env.GH_PROMPT_DISABLED = '1';
    env.GH_NO_UPDATE_NOTIFIER = '1';
    env.GH_NO_EXTENSION_UPDATE_NOTIFIER = '1';
  }
  return env;
}

function resolveCli(command, args, env, project) {
  let direct;
  if (process.platform === 'win32') {
    const resolved = findOnPath(command, env);
    if (resolved && trustedPath(resolved, project)) {
      direct = platformInvocation({ command, args }, { env, resolve: () => resolved });
      if (direct.args.length > args.length && !trustedPath(direct.args[0], project)) return null;
    }
  } else {
    for (const dir of env.PATH.split(path.delimiter).filter(Boolean)) {
      const file = path.join(dir, command);
      try {
        if (!trustedPath(file, project) || !fs.statSync(file).isFile()) continue;
        fs.accessSync(file, fs.constants.X_OK);
        direct = { command: file, args };
        break;
      } catch { /* Skip a missing binary. */ }
    }
  }
  return direct && trustedPath(direct.command, project) ? direct : null;
}

// Codex sends one JSON-RPC message per line. Start no threads and request
// neither a token nor a refresh. Unrelated server messages are ignored.
function readHealth(child, entry, directory, includeLimits, timeout) {
  return new Promise(resolve => {
    let done = false;
    let step = 1;
    let size = 0;
    let output = '';
    let current = unknown();
    const codex = entry.provider === 'codex';
    const timer = setTimeout(() => finish(current), timeout);
    function finish(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (child.stdin) child.stdin.end();
      if (child.exitCode === null && !child.killed) {
        // Allow the server to observe stdin EOF before terminating the shim.
        const cleanup = setTimeout(() => {
          if (child.exitCode === null) child.kill();
        }, 250);
        cleanup.unref();
        child.once('close', () => clearTimeout(cleanup));
      }
      resolve(result);
    }
    function send(method, params, id) {
      child.stdin.write(JSON.stringify({ method, params, id }) + '\n');
    }
    function incoming(line) {
      const message = JSON.parse(line);
      if (message?.method || message?.id !== step) return;
      if (message.error || !message.result) return finish(current);
      if (step === 1) {
        const home = message.result.codexHome;
        if (home != null && (!stamp(home) || !path.isAbsolute(home) || path.relative(directory, home))) {
          return finish(unknown());
        }
        send('initialized', {});
        send('account/read', { refreshToken: false }, ++step);
      } else if (step === 2) {
        current = parseCodex(entry, message.result);
        if (includeLimits && current.status === 'observed') send('account/rateLimits/read', {}, ++step);
        else finish(current);
      } else {
        finish({ ...current, limits: parseLimits(message.result) });
      }
    }
    child.on('error', e => finish(e.code === 'ENOENT' ? { status: 'unavailable' } : unknown()));
    child.once('close', code => {
      if (!done) finish(codex ? current : parseCli(entry, output, code, directory));
    });
    child.stdout.on('error', () => finish(unknown()));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      if (done) return;
      size += Buffer.byteLength(chunk);
      if (size > LIMIT) return finish(unknown());
      output += chunk;
      if (!codex) return;
      let end;
      while (!done && (end = output.indexOf('\n')) >= 0) {
        const line = output.slice(0, end).trim();
        output = output.slice(end + 1);
        try { if (line) incoming(line); } catch { finish(unknown()); }
      }
    });
    if (codex) {
      child.stdin.on('error', () => finish(unknown()));
      send('initialize', { clientInfo: { name: 'citadel_accounts', title: 'Citadel', version: '1.0.0' } }, step);
    }
  });
}

function createNative(home, { env = process.env, start = spawn, timeout = 12000 } = {}) {
  function invocation(entry, directory, project, args) {
    requireProvider(entry.provider);
    const effective = cliEnvironment(home, env, entry, directory, project);
    const command = entry.provider === 'github' ? 'gh' : entry.provider;
    let cli;
    try { cli = resolveCli(command, args, effective, project); } catch { /* Unusable shim. */ }
    requireAccount(cli, 'PROVIDER_UNAVAILABLE');
    return { ...cli, env: effective };
  }

  async function probe(entry, directory, project, includeLimits) {
    // A different ambient GH selector could point at another account. Never
    // certify the default keychain on behalf of that actor.
    if (entry.provider === 'github' && ['GH_TOKEN', 'GITHUB_TOKEN', 'GH_CONFIG_DIR', 'GH_HOST',
      'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN', 'XDG_CONFIG_HOME'].some(key => env[key])) return unknown();
    try {
      const cli = invocation(entry, directory, project, PROBES[entry.provider]);
      const child = start(cli.command, cli.args, {
        env: cli.env, cwd: directory, shell: false, windowsHide: true,
        stdio: [entry.provider === 'codex' ? 'pipe' : 'ignore', 'pipe', 'ignore'],
      });
      return await readHealth(child, entry, directory, includeLimits, timeout);
    } catch (error) {
      return error.code === 'PROVIDER_UNAVAILABLE' ? { status: 'unavailable' } : unknown();
    }
  }

  async function interact(action, entry, directory, project) {
    requireAccount(entry.provider !== 'github', 'GITHUB_NATIVE_ONLY');
    requireAccount(['login', 'launch', 'logout'].includes(action), 'INVALID_ACTION');
    const args = action === 'launch' ? [] : entry.provider === 'claude' ? ['auth', action] : [action];
    const cli = invocation(entry, directory, project, args);
    await new Promise((resolve, reject) => {
      const fail = () => reject(new AccountError('PROVIDER_FAILED'));
      let child;
      try {
        child = start(cli.command, cli.args, {
          env: cli.env, cwd: action === 'launch' ? project : directory, shell: false, stdio: 'inherit',
        });
      } catch { return fail(); }
      child.once('error', fail);
      child.once('close', code => code === 0 ? resolve() : fail());
    });
  }
  return { probe, interact };
}

module.exports = { createNative, parseCli, parseCodex, parseLimits, readHealth };
