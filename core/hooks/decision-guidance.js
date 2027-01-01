'use strict';

const fs = require('fs');
const path = require('path');
const { ALL_PATTERNS, SECRETS_PATTERNS } = require('../policy/external-actions');

const LABELS = new Set(ALL_PATTERNS.map(p => p.label));
const SECRETS = new Set(SECRETS_PATTERNS.map(p => p.label));
const STEPS = new Map([
  ['gh api (mutating)', 'Prepare a private preview of the target record, fields to change and expected result.'],
  ['gh release create', 'Prepare the tag, exact revision, asset checks and release notes for review.'],
  ['gh pr merge', 'Prepare the PR, expected head, base and required checks for review.'],
  ['gh repo fork', 'Identify the source, destination owner and intended visibility.'],
  ['git push --delete', 'Identify the remote, branch and last known revision before any deletion.'],
  ['gh issue delete', 'Identify the issue and what would be lost before any deletion.'],
]);

// A hard refusal happens before consent lookup. Its outcome cannot be changed by
// replying in chat, nor by consuming or granting a soft-action consent token.
function terminalHandoff(label) {
  const safeLabel = LABELS.has(label) ? label : 'external action';
  const review = STEPS.get(safeLabel) || 'Prepare the exact target, proposed change and expected result for review.';
  return {
    message: '[Citadel] Blocked by policy. ' + safeLabel + ' requires approval outside this command hook.\n' +
      'This command did not run. Chat approval cannot unlock it. Do not retry, ask for the same confirmation again, or bypass the block.\n' +
      review + ' Omit secrets. Leave the action pending for the owner. ' +
      'Check the destination and acting account before any approved action. Verify the resulting state with a read-only check before reporting success.\n',
    data: { label: safeLabel, tier: 'hard', retry: false, chat_approval: false, next: 'owner_review', verify: 'read_back' },
  };
}

const MAX_BYTES = 256 * 1024;
const MAX_LINES = 2048;
const WINDOW_MS = 24 * 60 * 60 * 1000;

// The root is chosen by the caller. Never traverse a link inside a repository
// or open a device, FIFO or multiply linked file on behalf of a dashboard.
function readTail(root, name, segments = ['.planning', 'telemetry']) {
  let dir = path.resolve(root);
  for (const segment of ['', ...segments]) {
    dir = path.join(dir, segment);
    if (!fs.lstatSync(dir).isDirectory()) throw new Error('Unsafe telemetry directory');
  }
  const file = path.join(dir, name);
  const before = fs.lstatSync(file, { bigint: true });
  if (!before.isFile() || before.nlink !== 1n) throw new Error('Unsafe telemetry file');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
  try {
    const stat = fs.fstatSync(fd, { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n || stat.dev !== before.dev || stat.ino !== before.ino ||
        stat.size > Number.MAX_SAFE_INTEGER) throw new Error('Unsafe telemetry descriptor');
    const length = Number(stat.size);
    const start = Math.max(0, length - MAX_BYTES);
    // Peek one byte back to retain complete records at the trim boundary.
    const offset = start > 0 ? start - 1 : 0;
    const buf = Buffer.alloc(length - offset);
    if (fs.readSync(fd, buf, 0, buf.length, offset) !== buf.length) throw new Error('Short read');
    const newline = start ? buf.indexOf(10) : -1;
    if (start && newline === -1) return { lines: [], truncated: true };
    const lines = buf.toString('utf8', newline + 1).split(/\r?\n/).filter(Boolean);
    return { lines: lines.slice(-MAX_LINES), truncated: !!start || lines.length > MAX_LINES };
  } finally {
    fs.closeSync(fd);
  }
}

function readSource(root, name, now, consume) {
  const result = { state: 'available', truncated: false, invalid_lines: 0, records: null };
  let tail;
  try {
    tail = readTail(root, name);
  } catch (error) {
    result.state = error.code === 'ENOENT' ? 'missing' : 'unreadable';
    return result;
  }
  result.truncated = tail.truncated;
  if (tail.truncated && !tail.lines.length) {
    // The entire tail can belong to one oversized record. Zero would imply
    // the absence of blocks when there was no complete record to examine.
    result.state = 'unreadable';
    return result;
  }
  let records = 0;
  for (const line of tail.lines) {
    try {
      const item = JSON.parse(line);
      const time = typeof item?.timestamp === 'string' ? Date.parse(item.timestamp) : NaN;
      if (!Number.isFinite(time) || time > now || (item.schema !== undefined && item.schema !== 1)) {
        result.invalid_lines++;
      } else if (time >= now - WINDOW_MS) {
        if (consume(item)) records++;
        else result.invalid_lines++;
      }
    } catch {
      result.invalid_lines++;
    }
  }
  if (!records && result.invalid_lines) result.state = 'unreadable';
  else result.records = records;
  return result;
}

function classify(item) {
  if (item.hook !== 'external-action-gate') return null;
  if (item.action === 'blocked-invariant') return 'invariant';
  if (item.action === 'first-encounter' || item.action === 'consent-block') return 'consent';
  if (item.action !== 'blocked') return null;
  // Older versions retained a command prefix after the label. Neither return it
  // nor use a truncated prefix to guess whether two actions were identical.
  const label = typeof item.detail === 'string' ? item.detail.split(':', 1)[0] : '';
  if (label === 'protected branch' || label.startsWith('delete protected branch ')) return 'protected_branch';
  if (SECRETS.has(label)) return 'secret';
  if (LABELS.has(label)) return label.startsWith('gh ') ? 'github_write' : 'git_write';
  return 'other';
}

// This is only project metadata. A host can load a plugin, a global hook
// or a different policy. Never execute a command read from this file.
function localCodexMatch(root) {
  try {
    const input = readTail(root, 'hooks.json', ['.codex']);
    if (input.truncated) return 'unreadable';
    const pre = JSON.parse(input.lines.join('\n')).hooks?.PreToolUse;
    if (!Array.isArray(pre)) return 'other';
    let old = false, patch = false;
    for (const entry of pre) {
      if (typeof entry?.matcher !== 'string' || !Array.isArray(entry.hooks)) continue;
      if (!entry.hooks.some(hook => typeof hook?.command === 'string' && hook.command.includes('codex-adapter.js'))) continue;
      if (entry.matcher === 'apply_patch') patch = true;
      if (['Edit|Write', 'Edit|Write|Bash|Agent'].includes(entry.matcher)) old = true;
    }
    return old ? patch ? 'mixed' : 'legacy' : patch ? 'apply_patch' : 'other';
  } catch (e) { return e.code === 'ENOENT' ? 'absent' : 'unreadable'; }
}

function readDecisionSummary(projectRoot, { now = Date.now() } = {}) {
  if (!Number.isFinite(now)) throw new TypeError('Expected a numeric clock in milliseconds');
  const categories = { github_write: 0, git_write: 0, protected_branch: 0, invariant: 0, secret: 0, consent: 0, other: 0 };
  const decisions = readSource(projectRoot, 'hook-errors.jsonl', now, item => {
    if (typeof item.hook !== 'string' || typeof item.action !== 'string') return false;
    const category = classify(item);
    if (category) categories[category]++;
    return true;
  });
  if (decisions.records === null) for (const k of Object.keys(categories)) categories[k] = null;
  let shell = 0, edits = 0, calls = 0, postEdits = 0, timings = 0;
  const audit = readSource(projectRoot, 'audit.jsonl', now, item => {
    if (typeof item.event !== 'string') return false;
    if (item.event === 'tool-call') {
      if (typeof item.tool !== 'string') return false;
      calls++;
      if (item.tool === 'Bash') shell++;
      if (item.tool === 'Edit' || item.tool === 'Write') edits++;
    }
    return true;
  });
  const timing = readSource(projectRoot, 'hook-timing.jsonl', now, item => {
    if (typeof item.event !== 'string' || typeof item.hook !== 'string') return false;
    if (item.event === 'timing') {
      timings++;
      if (item.hook === 'post-edit') postEdits++;
    }
    return true;
  });
  const sources = { decisions, audit, timing };
  const all = Object.values(sources);
  const limitations = ['Events in the last 24 hours. Counts cannot identify distinct decisions, approvals or time spent.'];
  if (all.some(s => s.truncated)) limitations.push('Only the last 256 KiB and up to 2,048 lines per source were sampled.');
  if (all.some(s => s.invalid_lines)) limitations.push('Unrecognized or damaged records were omitted.');
  if (all.some(s => s.records === null)) limitations.push('Missing or unreadable sources have unknown counts.');
  const observed = edits > 0 && postEdits > 0;
  const localCodex = localCodexMatch(projectRoot);
  if (['legacy', 'mixed'].includes(localCodex)) {
    limitations.push('Project-local Codex hooks include legacy edit matchers. Identify the active installation and check for duplicates before changing it.');
  }
  limitations.push(observed
    ? 'Historical edit and timing records do not establish current hook health.'
    : 'Edit coverage unconfirmed. Check the active runtime hook configuration and run a fresh edit probe.');
  const state = all.every(s => s.state === 'missing') ? 'missing'
    : all.every(s => s.records === null) ? 'unreadable'
      : all.some(s => s.records === null || s.truncated || s.invalid_lines) ? 'partial' : 'available';
  return {
    schema_version: 1, state,
    blocked: decisions.records === null ? null : Object.values(categories).reduce((a, b) => a + b, 0),
    categories,
    coverage: {
      audit_events: audit.records === null ? null : calls,
      shell_events: audit.records === null ? null : shell,
      edit_events: audit.records === null ? null : edits,
      timing_events: timing.records === null ? null : timings,
      post_edit_events: timing.records === null ? null : postEdits,
      local_codex: localCodex,
      status: observed ? 'observed' : 'unconfirmed',
    },
    sources, limitations,
  };
}

// A trusted host can prepare a separate, typed review before dispatch.
// No approval flags or grants are accepted from PreToolUse input.
module.exports = {
  terminalHandoff,
  readDecisionSummary,
  prepareNotificationRead: require('./notification-read').prepareNotificationRead,
  reviewGitHubInbox: require('./notification-read').reviewGitHubInbox,
};
