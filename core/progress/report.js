'use strict';

const { SOURCES } = require('../observations');
const { describeTrial } = require('./trials');

// Only maintainer-authored test ideas. Public metadata informs priority,
// never instructions, commands, prompts, PR text or a permission decision.
const local = {
  approvals: ['Repeated approval friction', 'Record a denied action, a retried action and a permitted read. Require one useful next step and no policy bypass.', 'corrections'],
  hooks: ['Verify edit coverage', 'Run a fresh disposable write and edit through the active host. Confirm both events reached the expected hooks.', 'recovery'],
  ci: ['First-attempt reliability', 'Replay the affected test and distinguish cancelled jobs from assertions. Include a known failure to detect masked failures.', 'recovery'],
  accounts: ['Keep work with its owner', 'Change the project profile, expire a login and change the GitHub actor. Require an explicit handoff before a new session.', 'attention'],
  recovery: ['Recover without duplicate work', 'Interrupt before, during and after an external effect. Reconcile the effect before allowing a continuation.', 'recovery'],
  cost: ['Cost per verified outcome', 'Run the same held-out cases on the current and proposed route. Include review time, retries and the full cost of both routes.', 'cost'],
};

function idea(focus, pin) {
  const source = SOURCES.find(s => s.id === focus);
  if (!source) {
    const [title, test, metric] = local[focus];
    return { focus, title, test, metric, source: null };
  }
  return {
    focus, title: source.interest, test: source.proposal,
    metric: ['symphony', 'promptfoo'].includes(focus) ? 'recovery' : 'attention',
    source: { repo: source.repo, license: source.license, sha: pin,
      url: 'https://github.com/' + source.repo + '/blob/' + pin + '/' + source.path },
  };
}

function opportunities(scan, decisions, trials, work) {
  const out = [];
  const add = (id, why, priority, pin = null) => {
    const trial = trials.find(t => t.focus === id && t.pin === pin);
    if (trial && (pin || !['rejected', 'retained'].includes(trial.verdict))) return;
    out.push({ ...idea(id, pin), why, priority });
  };
  for (const job of work?.jobs || []) {
    if (job.effect === 'pending') {
      add('recovery', 'An external effect needs reconciliation. Do not replay it.', 100);
      break;
    }
  }
  if (work?.selections?.some(s => !['unchecked', 'ready'].includes(s.status))) {
    add('accounts', 'A project profile needs attention. Check the active identity before resuming.', 95);
  }
  if (decisions.coverage.status !== 'observed' && decisions.coverage.audit_events > 0) {
    add('hooks', ['legacy', 'mixed'].includes(decisions.coverage.local_codex)
      ? 'Project-local Codex hooks have legacy edit matchers. Check which installation the host actually uses.'
      : 'There is tool activity without confirmed edit coverage. Check the recording path first.', 90);
  }
  if (decisions.blocked > 0) {
    add('approvals', decisions.blocked + ' blocked events over 24 hours. Distinct human decisions are unknown.', 85);
  }
  const ci = scan?.ci;
  if (ci?.failed || ci?.retried) {
    add('ci', ci.failed + ' failed and ' + ci.retried + ' passed after reruns in the latest ' + ci.count + ' runs.', 80);
  }
  for (const u of scan?.upstream || []) {
    if (u.status !== 'unknown') add(u.id, u.status === 'changed'
      ? 'A reference changed. Inspect the source before adopting anything.'
      : 'Recorded reference. Test whether this pattern helps Citadel.', u.status === 'changed' ? 70 : 30, u.sha);
  }
  return out.sort((a, b) => b.priority - a.priority);
}

function windowReport(trials, now, days) {
  const after = now - days * 86400000;
  const rows = trials.flatMap(t => t.evidence).filter(r => Date.parse(r.at) >= after && Date.parse(r.at) <= now);
  const total = key => rows.reduce((n, r) => n + r[key], 0);
  const accepted = rows.filter(r => r.accepted).length;
  const costs = rows.filter(r => r.cost_micros !== null).length;
  return {
    days, attempts: rows.length, accepted, seconds: total('seconds'),
    seconds_per_accepted: accepted ? total('seconds') / accepted : null,
    cost_coverage: costs, micros_per_accepted: accepted && rows.length === costs ? total('cost_micros') / accepted : null,
    corrections: total('corrections'), retries: total('retries'), abandoned: rows.filter(r => r.outcome === 'abandoned').length,
    incidents: rows.filter(r => r.incident !== 'none' || (r.outcome === 'accepted' && !r.matched)).length,
  };
}

function review({ state, scan, decisions, work, now }) {
  const trials = state.trials.map(describeTrial).reverse();
  const ideas = opportunities(scan, decisions, trials, work);
  const action = ['rollback', 'stop', 'recheck', 'review', 'collect', 'hold']
    .map(status => trials.find(t => t.verdict === status)).find(Boolean);
  const verbs = { rollback: 'Investigate regression in', stop: 'Stop and inspect', recheck: 'Recheck',
    review: 'Review', collect: 'Continue', hold: 'Review missing proof for' };
  const next = action
    ? { title: verbs[action.verdict] + ' ' + action.id.replaceAll('-', ' '), reason: action.reason, command: 'citadel progress brief ' + action.id }
    : ideas.length
      ? { title: ideas[0].title, reason: ideas[0].why, command: 'citadel progress brief ' + ideas[0].focus }
      : { title: 'Gather current evidence', reason: 'Check the public Citadel test runs and upstream references.', command: 'citadel progress scan' };
  return { schema: 1, demo: !!scan?.demo, as_of: new Date(now).toISOString(), scan, decisions, next, ideas,
    trials, windows: [1, 7, 30].map(d => windowReport(trials, now, d)), history: state.history };
}

function brief(report, key) {
  const trial = report.trials.find(t => t.id === key);
  const proposal = trial ? { ...idea(trial.focus, trial.pin), metric: trial.metric }
    : report.ideas.find(i => i.focus === key) || (Object.hasOwn(local, key) && idea(key));
  if (!proposal) return null;
  const { title, test, source, metric, focus } = proposal;
  const lines = ['# ' + title, '', test, ''];
  if (source) lines.push('Pattern from ' + source.repo + ' (' + source.license + '). Review the [pinned source](' + source.url + ').', '');
  if (proposal.why) lines.push(proposal.why, '');
  if (focus === 'hooks') lines.push(...report.decisions.limitations, '',
    'In the source checkout, run node scripts/test-decision-guidance.js for an isolated adapter check. Confirm the active host separately with a disposable edit. Preserve user-owned configuration.', '');
  if (focus === 'ci') for (const c of report.scan?.ci.cases || []) {
    lines.push('- Run ' + c.id + ' · ' + c.initial + (c.url ? ' · ' + c.url : ''));
  }
  lines.push('', '## Proof', '',
    'Freeze at least three held-out outputs before changing one behavior. Keep the verifier, tasks and runtime fixed unless the runtime is the variable.',
    'Record both arms in the assigned order. Count failed attempts, retries, corrections, elapsed time and active human seconds.',
    'Primary measure is ' + metric + '. Protect verified acceptance, keep elapsed overhead within 15% and avoid extra retries.',
    'Stop on a false pass, a wrong account, duplicate effects or a policy bypass.', '');
  if (trial) {
    lines.push('## Local result', '', trial.id + ' · ' + trial.verdict + ' · ' + trial.reason, '');
    if (trial.change) lines.push(trial.change.measure + ' · ' + trial.change.value +
      (trial.change.unit === '%' ? '%' : ' percentage points') + ' versus baseline', '');
    for (const arm of ['baseline', 'candidate', 'followup']) {
      const a = trial[arm];
      if (a) lines.push('- ' + arm + ' · ' + a.accepted + '/' + a.recorded + ' accepted · ' +
        a.seconds + ' active seconds · ' + a.corrections + ' corrections · ' + a.retries + ' retries · ' +
        (a.cost_micros === null ? 'cost unknown' : '$' + (a.cost_micros / 1e6).toFixed(6)));
    }
    if (trial.next) lines.push('', 'Next case is ' + trial.next.case + ' on ' + trial.next.arm + '.');
    if (trial.next?.run_id) lines.push('Use the assigned signed receipt run id ' + trial.next.run_id + '.');
  } else {
    lines.push('citadel progress start my-change --focus ' + focus + ' --metric ' + metric + ' --plan cases.json');
  }
  lines.push('', '## Review and rollback', '',
    'Review the diff and independent checks before adoption. Compare ten later jobs against the baseline. If the gain disappears, restore the previous behavior and keep the failing case.',
    'This local comparison cannot establish a product-wide improvement or authorize a merge.');
  return lines.join('\n') + '\n';
}

module.exports = { review, brief };
