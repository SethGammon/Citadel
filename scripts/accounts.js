#!/usr/bin/env node
'use strict';

const { createAccounts, AccountError } = require('../core/accounts/service');
const { requireAccount } = require('../core/accounts/store');

const HELP = [
  'citadel accounts [command] [--project-root PATH] [--json]',
  '  list                         List local aliases and project selections offline',
  '  status [PROVIDER [ALIAS]]    Check native sign-in and available quota',
  '  add PROVIDER ALIAS           Create an empty profile',
  '  login PROVIDER ALIAS         Sign in with Codex or Claude and bind this identity',
  '  bind PROVIDER ALIAS          Bind an existing native sign-in (GitHub active user)',
  '  select PROVIDER ALIAS        Verify and select for this project',
  '  pick PROVIDER                Inspect profiles and choose one in your terminal',
  '  launch PROVIDER              Open the selected Codex or Claude terminal',
  '  clear PROVIDER               Clear this project selection',
  '  logout PROVIDER ALIAS        Sign out through Codex or Claude',
  '  remove PROVIDER ALIAS        Forget an unused alias, leaving native files intact',
  '',
  'Providers are codex, claude and github. Choose a short alias like work.',
  'Login, bind, launch and logout require your terminal and reject --json.',
  'For GitHub, check gh auth status first. Citadel never switches your gh user.',
  'Example: citadel accounts add codex work',
  '         citadel accounts login codex work',
  '         citadel accounts select codex work',
  '         citadel accounts launch codex',
].join('\n');

const errors = {
  INVALID_ARGUMENTS: 'Run citadel accounts --help for supported commands.',
  INVALID_ALIAS: 'Use 1–32 lowercase letters, digits or hyphens, starting with a letter. Avoid secrets.',
  INVALID_PROJECT: 'Choose an existing project directory.',
  INVALID_PROVIDER: 'Choose codex, claude or github.',
  INTERACTIVE_REQUIRED: 'Run in an interactive terminal without --json.',
  ACCOUNT_NOT_FOUND: 'No such alias. Run citadel accounts list.',
  ACCOUNT_STORE_BUSY: 'Another profile update is in progress. Retry after it completes.',
  ACCOUNT_STORE_FULL: 'Local account storage is full. Clear unused selections or remove unused aliases.',
  DUPLICATE_ALIAS: 'That provider already has an alias with this name.',
  ACCOUNT_IN_USE: 'Clear this selection in every project that uses it before removing it.',
  ACCOUNT_UNBOUND: 'Run login or bind for this alias before selecting it.',
  NO_SELECTION: 'Select a verified account in this project first.',
  IDENTITY_CHANGED: 'The native user changed. Restore the original user or create a new alias.',
  ACCOUNT_CHANGED: 'The selection or profile changed. Check status and retry.',
  IDENTITY_UNKNOWN: 'The provider could not verify this user. Check your CLI version and native sign-in.',
  SIGNED_OUT: 'Sign in with the original user before continuing.',
  GITHUB_NATIVE_ONLY: 'Manage GitHub sign-in with gh directly. Bind and select the active user here.',
  PROVIDER_UNAVAILABLE: 'Check the native CLI installation and profile directory.',
  PROVIDER_FAILED: 'The native command did not complete successfully.',
  MISSING_ACCOUNT_DIRECTORY: 'The native profile directory is missing.',
  INVALID_ACCOUNT_STORE: 'The local account settings are invalid. See docs/ACCOUNTS.md.',
  UNSAFE_ACCOUNT_STORE: 'Check account directory permissions and choose a separate project folder.',
  ACCOUNT_ERROR: 'Could not access local accounts.',
};

function parse(argv, cwd) {
  const words = [];
  let project;
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json' && !json) json = true;
    else if (arg === '--project-root' && !project) {
      project = argv[++i];
      requireAccount(project && !project.startsWith('-'), 'INVALID_ARGUMENTS');
    } else {
      requireAccount(arg && !arg.startsWith('-'), 'INVALID_ARGUMENTS');
      words.push(arg);
    }
  }
  const [action = 'list', provider, alias] = words;
  const arity = { list: 0, add: 2, login: 2, bind: 2, select: 2, pick: 1, launch: 1, clear: 1, logout: 2, remove: 2 };
  requireAccount(action === 'status' ? words.length <= 3
    : Object.hasOwn(arity, action) && Math.max(0, words.length - 1) === arity[action], 'INVALID_ARGUMENTS');
  if (['login', 'bind', 'launch', 'logout', 'pick'].includes(action)) requireAccount(!json, 'INTERACTIVE_REQUIRED');
  return { action, provider, alias, project: require('node:path').resolve(cwd, project || '.'), json };
}

function format(result) {
  if (Array.isArray(result)) return result.map(format).join('\n') || 'No enrolled accounts. Run citadel accounts --help.';
  const label = [result.provider, result.alias].filter(Boolean).join(' ');
  if (result.removed) return label + ' removed.' + (result.provider === 'github' ? ''
    : ' Native files retained under ~/.citadel-accounts/instances/' + result.ref);
  if (result.completed) return label + ' session ended.';
  if (!result.alias) return label + ' selection cleared for this project.';
  const quota = result.limits;
  return (result.selected ? '* ' : '  ') + label + '  ' + result.status
    + (quota ? '  ' + quota.used_percent + '% used' + (quota.resets_at ? ' until ' + quota.resets_at : '')
      : result.status === 'ready' ? '  quota unknown' : '');
}

async function pick(api, project, provider, io, ask) {
  requireAccount(ask || (io.stdin?.isTTY && io.stdout.isTTY), 'INTERACTIVE_REQUIRED');
  const rows = await api.inspectAccounts(project, { provider });
  requireAccount(rows.length, 'ACCOUNT_NOT_FOUND');
  rows.forEach((row, i) => io.stdout.write((i + 1) + '  ' + format(row) + '\n'));
  const term = ask ? null : require('node:readline/promises').createInterface({ input: io.stdin, output: io.stdout });
  try {
    const prompt = 'Choose a ready profile by number or press Enter to cancel > ';
    const answer = (await (ask ? ask(prompt) : term.question(prompt))).trim();
    if (!answer) return null;
    const choice = rows.find((_, i) => String(i + 1) === answer);
    requireAccount(choice?.status === 'ready', 'INVALID_ARGUMENTS');
    return await api.select(project, provider, choice.alias, { expectedRef: choice.ref });
  } finally { term?.close(); }
}

async function main(argv, { cwd = process.cwd(), io = process, accounts, ask } = {}) {
  try {
    if (argv.length === 1 && ['--help', '-h', 'help'].includes(argv[0])) {
      io.stdout.write(HELP + '\n');
      return 0;
    }
    const { action, provider, alias, project, json } = parse(argv, cwd);
    const api = accounts || createAccounts();
    let result;
    switch (action) {
      case 'status': result = await api.inspectAccounts(project, { provider, alias }); break;
      case 'list': result = api.listAccounts(project); break;
      case 'pick':
        result = await pick(api, project, provider, io, ask);
        if (!result) return 0;
        break;
      case 'login':
      case 'bind': result = await api.bind(project, provider, alias, { login: action === 'login' }); break;
      case 'logout':
      case 'launch': result = await api.interact(project, action, provider, alias); break;
      default: result = await api[action](project, provider, alias);
    }
    io.stdout.write((json ? JSON.stringify(result) : format(result)) + '\n');
    return 0;
  } catch (error) {
    const code = error instanceof AccountError && Object.hasOwn(errors, error.code) ? error.code : 'ACCOUNT_ERROR';
    io.stderr.write((argv.includes('--json') ? JSON.stringify({ error: code }) : errors[code]) + '\n');
    return 1;
  }
}

module.exports = { main, HELP };
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
