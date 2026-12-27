'use strict';

const path = require('node:path');
const { check, ProgressError } = require('./store');
const { AccountError } = require('../accounts/store');

const messages = {
  INVALID_ARGUMENTS: 'Check the arguments against --help. Specify each option only once.',
  INVALID_ARTIFACT: 'Use a regular, single-link file within the size limit.',
  EMPTY_ARTIFACT: 'Use a nonempty artifact.',
  INVALID_PLAN: 'Use a JSON array of unique case ids and expected SHA-256 digests.',
  INVALID_VERIFIER: 'Supply a trusted Ed25519 public key in SPKI PEM format.',
  INVALID_RUN: 'Check all run fields. Accepted results require an artifact and active seconds cannot exceed elapsed time.',
  INVALID_DECISION: 'Choose keep or reject once. Record a rollback only after a failed follow-up.',
  NEED_FOLLOWUPS: 'Freeze ten new comparable jobs with distinct ids in --plan FILE before keeping a change.',
  TRIAL_ACTIVE: 'Finish or reject the open comparison before starting another.',
  INVALID_STATE: 'The private journal is invalid. Inspect it locally before continuing.',
  INVALID_OBSERVATION: 'The public evidence did not pass validation.',
  MISSING_REFERENCE: 'No matching trial or usable reference. Run citadel progress scan to check upstream sources.',
  DUPLICATE_ID: 'Choose a new id. Existing records are preserved.',
  TRIAL_MISSING: 'Run citadel progress review to find the trial.',
  TRIAL_CLOSED: 'This trial has no open slot. Review the saved evidence.',
  REVIEW_BLOCKED: 'The comparison has not qualified for review. Keep the result and investigate.',
  OUT_OF_ORDER: 'Record the next assigned case and arm shown by citadel progress review.',
  STALE_STATE: 'The journal changed during the check. Refresh before proceeding.',
  STORE_FULL: 'The private journal reached its size limit. Preserve it for review.',
  STORE_BUSY: 'Another process is updating this checkout. Wait for it to finish.',
  UNSAFE_STORE: 'Use a checkout separate from the private user store. Check links and access permissions.',
  SESSION_BUSY: 'This checkpoint is already in use. Finish the active session first.',
  GIT_UNAVAILABLE: 'Check Git availability and use a trusted checkout with an initial commit.',
  GIT_ROOT_REQUIRED: 'Use the top level of the Git checkout.',
  UNSAFE_WORKTREE: 'Review links, submodules or special files before taking a checkpoint.',
  LARGE_WORKTREE: 'Commit or isolate the reviewed changes first. Checkpoints support up to 1,024 changed files and 64 MiB.',
  WORKSPACE_CHANGED: 'Review the changed branch, index or files. Save under the original profile or preview a handoff with --review-changes.',
  ACCOUNT_CHANGED: 'The selected profile changed. Restore it or preview a handoff.',
  OWNER_UNVERIFIED: 'The coding profile is unverified. Inspect citadel accounts status.',
  GITHUB_UNVERIFIED: 'The GitHub actor is unverified. Check the current native login and project selection.',
  SELECT_PROFILE: 'Select a verified project profile with citadel accounts select.',
  SAME_PROFILE: 'The selected profiles already own this checkpoint.',
  ACTOR_CHANGE_REQUIRED: 'The GitHub actor changed. Review it and request an explicit handoff with --github.',
  STALE_PREVIEW: 'The preview is out of date. Inspect the destination again before confirming.',
  NEED_EVIDENCE: 'Reconcile a pending action with --resolution applied or absent and --evidence FILE.',
  EFFECT_PENDING: 'Inspect the remote result first. Record the evidence with citadel work reconcile. Do not repeat the action.',
  NO_ACTIVE_JOB: 'Choose an open checkpoint from citadel work list.',
  FAILED: 'Operation failed. Check the project root, selected files and local permissions.',
};

function parse(argv, fallback, specs, cwd) {
  const flags = new Set(['json', 'launch', 'pending', 'github', 'all', 'review-changes']);
  const values = Object.create(null);
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('-')) { words.push(arg); continue; }
    const key = arg.slice(2);
    check(arg.startsWith('--') && key && !Object.hasOwn(values, key), 'INVALID_ARGUMENTS');
    if (flags.has(key)) values[key] = true;
    else {
      const next = argv[++i];
      check(next && !next.startsWith('-'), 'INVALID_ARGUMENTS');
      values[key] = next;
    }
  }
  const action = words.shift() ?? fallback;
  check(Object.hasOwn(specs, action), 'INVALID_ARGUMENTS');
  const [arity, ...options] = specs[action];
  check(words.length === arity, 'INVALID_ARGUMENTS');
  const allowed = new Set(['json', 'project-root', ...options.map(o => o.replace(/^\?/, ''))]);
  check(Object.keys(values).every(k => allowed.has(k)) &&
    options.every(k => k.startsWith('?') || Object.hasOwn(values, k)), 'INVALID_ARGUMENTS');
  const project = path.resolve(cwd, values['project-root'] ?? '.');
  return { action, words, values, project, file: p => path.resolve(cwd, p) };
}

function command({ help, fallback, specs, execute, format }) {
  return async function main(argv, options = {}) {
    const { io = process, cwd = process.cwd() } = options;
    const json = argv.includes('--json');
    if (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0])) {
      io.stdout.write(help);
      return 0;
    }
    try {
      const args = parse(argv, fallback, specs, cwd);
      const result = await execute(args, options);
      io.stdout.write((json ? JSON.stringify(result) : format(result, args)).trimEnd() + '\n');
      if (args.action === 'scan' && result.scan.status === 'unavailable') return 1;
      if (args.action === 'gate' && result.pass !== true) return 2;
      return 0;
    } catch (error) {
      const known = error instanceof ProgressError || error instanceof AccountError;
      const code = known && /^[A-Z_]{2,64}$/.test(error.code) ? error.code : 'FAILED';
      const message = messages[code] || 'Check citadel accounts list and verify the selected profile in an interactive terminal.';
      io.stderr.write((json ? JSON.stringify({ error: code, message }) : code + ' · ' + message) + '\n');
      return 1;
    }
  };
}

module.exports = { command };
