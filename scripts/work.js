#!/usr/bin/env node
'use strict';

const { command } = require('../core/progress/cli');
const { createWork } = require('../core/progress/work');
const { demoWork } = require('../core/progress/demo');
const { check } = require('../core/progress/store');

const HELP = [
  'citadel work [command] [--project-root PATH] [--json]',
  '  list                                               Offline project selections and checkpoints',
  '  check [--all]                                      Cache selected or all profiles on this dashboard for 15 min',
  '  start ID --provider codex|claude --next STEP [--github]',
  '  save ID --next STEP [--pending]                     Save edits or mark an unresolved effect',
  '  reconcile ID --resolution applied|absent --evidence FILE',
  '  resume ID [--launch]                               Verify pins and tree, optionally start a fresh terminal',
  '  brief ID                                           Review the minimal note for a fresh session',
  '  handoff ID --to codex|claude [--github] [--review-changes] [--confirm TOKEN]',
  '  finish ID                                          Close a checked job',
  '  demo                                               Synthetic offline example',
  '',
  'STEP is investigate, implement, verify, review or finish. Use a trusted Git root.',
  'Handoffs use the selected destination profile. The first call previews only.',
  'Reconciliation records your inspection. No command here performs an external write.',
  'A fresh terminal receives no conversation, credentials, approvals or generated prompt.',
  '',
].join('\n');

const specs = {
  list: [0], check: [0, '?all'], demo: [0], start: [1, 'provider', 'next', '?github'],
  save: [1, 'next', '?pending'], resume: [1, '?launch'], finish: [1],
  brief: [1], reconcile: [1, 'resolution', 'evidence'], handoff: [1, 'to', '?github', '?review-changes', '?confirm'],
};

function execute({ action, words, values: opts, project, file }, options) {
  if (action === 'demo') return demoWork();
  check(!(opts.json && opts.launch), 'INVALID_ARGUMENTS');
  const work = createWork({ ...options, project });
  return work.run(action, { ...opts, id: words[0], evidence: opts.evidence && file(opts.evidence),
    reviewChanges: opts['review-changes'], preview: note => (options.io || process).stdout.write(note + '\n') });
}

function job(j) {
  return [j.id, j.provider + '/' + (j.alias || 'removed'), 'GitHub ' + (j.github || 'unpinned'),
    j.head.slice(0, 9) + ' +' + j.changed + ' changed', j.status, 'effect ' + j.effect, 'next ' + j.next].join(' · ');
}

function format(result) {
  if (result.markdown) return result.markdown;
  if (result.jobs) {
    const lines = [result.demo ? 'SAMPLE · Project profiles' : 'Project profiles'];
    for (const r of result.profiles) {
      lines.push([(r.selected ? '* ' : '  ') + r.provider, r.alias, r.status, r.limits ? r.limits.used_percent + '% used' : 'quota unknown',
        r.at || 'no recent probe'].join(' · '));
    }
    if (!result.selections.length) lines.push('No selection. Run citadel accounts --help to set up a profile.');
    lines.push('', 'Checkpoints', ...result.jobs.map(job));
    if (!result.jobs.length) lines.push('No saved work. Start with citadel work --help.');
    return lines.join('\n');
  }
  if (result.destination) return [
    result.preview ? 'Preview only' : 'Handoff recorded', 'From  ' + job(result.from), 'To    ' + job(result.destination),
    result.changed ? 'The recorded tree changed. Review the current diff and untracked files. They will be visible to the new profile.'
      : 'Only the checkpoint changes. Review existing files before starting a fresh session.',
    'The new session can read this checkout. No transcript, previous approval or provider credential is copied.',
    result.preview ? 'To confirm this destination, repeat the same command with --confirm ' + result.confirm
      : 'Verify again with citadel work resume ' + result.destination.id,
  ].join('\n');
  return job(result) + (result.verified ? '\n' + (result.launched ? 'Interactive session ended.' :
    'Checked at this moment. Add --launch for a fresh interactive session.') : '');
}

const main = command({ help: HELP, fallback: 'list', specs, execute, format });
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, HELP };
