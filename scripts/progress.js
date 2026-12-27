#!/usr/bin/env node
'use strict';

const { command } = require('../core/progress/cli');
const { createProgress } = require('../core/progress');
const { demoReport } = require('../core/progress/demo');
const { FOCUS, METRICS, hashFile, loadPlan, loadRuns } = require('../core/progress/trials');
const { check } = require('../core/progress/store');
const { publicKeyFile } = require('../core/progress/proof');

const HELP = [
  'citadel progress [command] [--project-root PATH] [--json]',
  '  review                                      Read local evidence and the next action',
  '  scan [--limit 1..20]                        Read public Citadel CI and five upstream references',
  '  brief FOCUS|ID                              Prepare a test plan or local review in Markdown',
  '  fingerprint FILE                            Compute a golden artifact digest',
  '  start ID --focus FOCUS --metric METRIC --plan FILE [--public-key FILE]',
  '  import ID --from DIR                         Ingest ordered runs.json and fixed-name artifacts',
  '  gate ID [--stage review|retention]           Exit 0 for the requested milestone or 2 if blocked',
  '  record ID --case CASE --arm baseline|candidate|followup --outcome accepted|failed|rejected|abandoned',
  '            --seconds N --elapsed N --corrections N --retries N --incident INCIDENT',
  '            [--artifact FILE] [--cost-usd N] [--recovered yes|no]',
  '  decide ID keep --plan FILE                  Freeze ten later jobs after independent review',
  '  decide ID reject                            Preserve the result and close the trial',
  '  decide ID rollback                          Record a completed restoration after a regression',
  '  demo                                        Synthetic offline example',
  '',
  'FOCUS is ' + FOCUS.join(', ') + '.',
  'METRIC is ' + METRICS.join(', ') + '.',
  'INCIDENT is none, wrong-account, duplicate-effect, false-pass or policy-bypass.',
  'Plan files are arrays of {"id":"case-one","sha256":"<expected digest>"}. Use three or more cases.',
  'For signed receipts, pin a trusted public key and use operation_digest instead of sha256. See docs/PROGRESS.md.',
  'Seconds are active human time. Elapsed is total wall time. Include retries and failures.',
  'Only scan contacts GitHub. No command executes downloaded code, merges or publishes.',
  '',
].join('\n');

const specs = {
  review: [0], scan: [0, '?limit'], demo: [0], brief: [1], fingerprint: [1], decide: [2, '?plan'],
  start: [1, 'focus', 'metric', 'plan', '?public-key'],
  import: [1, 'from'],
  gate: [1, '?stage'],
  record: [1, 'case', 'arm', 'outcome', 'seconds', 'elapsed', 'corrections', 'retries', 'incident',
    '?artifact', '?cost-usd', '?recovered'],
};

function number(value) {
  check(/^(0|[1-9]\d{0,8})$/.test(value), 'INVALID_ARGUMENTS');
  return Number(value);
}

function micros(value) {
  if (value === undefined) return null;
  check(/^(0|[1-9]\d{0,5})(\.\d{1,6})?$/.test(value), 'INVALID_ARGUMENTS');
  return Math.round(Number(value) * 1e6);
}

function execute({ action, words, values: opts, project, file }, options) {
  const [id, choice] = words;
  if (action === 'demo') return demoReport();
  if (action === 'fingerprint') return { sha256: hashFile(file(id)) };
  const progress = createProgress({ ...options, project });
  switch (action) {
    case 'scan': return progress.scan(number(opts.limit ?? '20'));
    case 'brief': return progress.brief(id);
    case 'start': return progress.start({ id, focus: opts.focus, metric: opts.metric, cases: loadPlan(file(opts.plan)),
      signer: opts['public-key'] ? publicKeyFile(file(opts['public-key'])) : null });
    case 'import': return progress.ingest(id, loadRuns(file(opts.from)));
    case 'gate': return progress.gate(id, opts.stage);
    case 'record':
      check([undefined, 'yes', 'no'].includes(opts.recovered), 'INVALID_ARGUMENTS');
      return progress.record(id, {
        case: opts.case, arm: opts.arm, outcome: opts.outcome, artifact: opts.artifact ? file(opts.artifact) : null,
        seconds: number(opts.seconds), elapsed: number(opts.elapsed), corrections: number(opts.corrections),
        retries: number(opts.retries), cost_micros: micros(opts['cost-usd']), incident: opts.incident,
        recovered: opts.recovered === undefined ? null : opts.recovered === 'yes',
      });
    case 'decide': return progress.decide(id, choice, opts.plan && loadPlan(file(opts.plan)));
    default: return progress.report();
  }
}

function trial(t) {
  return [t.id + ' · ' + t.verdict, t.reason, t.next ? 'next ' + t.next.case + ' / ' + t.next.arm :
    'citadel progress brief ' + t.id, t.next?.run_id].filter(Boolean).join(' · ');
}

function format(r) {
  if (r.markdown) return r.markdown;
  if (r.sha256) return r.sha256;
  if (r.stage) return (r.pass ? 'Ready' : 'Blocked') + ' · ' + r.stage + ' · ' + trial(r);
  if (r.verdict) return trial(r);
  const ci = r.scan?.ci;
  const lines = [r.demo ? 'SAMPLE · Development review' : 'Development review · ' + r.as_of,
    '', r.next.title, r.next.reason, r.next.command, '', 'Public Citadel tests'];
  if (ci?.count) lines.push(ci.first + '/' + ci.count + ' first pass · ' + ci.retried + ' recovered · ' +
    ci.failed + ' failed · ' + ci.unknown + ' unknown · ' + r.scan.captured_at);
  else lines.push('Unknown · ' + (ci?.reason || 'no scan yet'));
  const d = r.decisions;
  lines.push('Local blocks over 24h · ' + (d.blocked ?? 'unknown') + ' · edit coverage ' + d.coverage.status,
    '', 'Recorded trial runs · operator-reported time and cost');
  for (const w of r.windows) {
    const effort = w.seconds_per_accepted === null ? 'unknown effort' : w.seconds_per_accepted.toFixed(1) + 's per accepted';
    const cost = w.micros_per_accepted === null ? 'cost unknown' : '$' + (w.micros_per_accepted / 1e6).toFixed(4) + ' per accepted';
    lines.push(w.days + 'd · ' + w.accepted + '/' + w.attempts + ' accepted · ' + effort + ' · ' + cost +
      ' · ' + w.corrections + ' corrections · ' + w.incidents + ' incidents');
  }
  if (r.trials.length) lines.push('', 'Trials', ...r.trials.map(trial));
  if (r.ideas.length) lines.push('', 'Ideas to test', ...r.ideas.map(i => i.focus + ' · ' + i.title + ' · ' + i.why));
  if (r.scan) lines.push('', 'Upstream references', ...r.scan.upstream.map(u =>
    u.id + ' · ' + u.status + ' · ' + (u.sha?.slice(0, 9) || u.reason)));
  return lines.join('\n');
}

const main = command({ help: HELP, fallback: 'review', specs, execute, format });
if (require.main === module) main(process.argv.slice(2)).then(code => { process.exitCode = code; });
module.exports = { main, HELP };
