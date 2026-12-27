'use strict';

// A fixed clock and immutable local examples. No real profiles, repository,
// account probes, Git worktree, telemetry or network needed.
const { demoSnapshot, summarize } = require('../observations');
const { digest } = require('./store');
const { validTrial } = require('./trials');
const { review } = require('./report');

function demoWork() {
  const at = '2026-01-01T00:00:00.000Z';
  const base = { at, closed: false, changed: 2, transfers: 0, aligned: true, github: 'maintainer',
    head: 'da52b9c4'.repeat(5), next: 'review', effect: 'none', provider: 'codex', alias: 'studio' };
  const selections = [
    { provider: 'codex', alias: 'studio', status: 'ready', at, limits: {
      used_percent: 63, window_minutes: 300, resets_at: '2026-01-01T02:00:00.000Z',
    } },
    { provider: 'claude', alias: 'review', status: 'ready', at, limits: null },
    { provider: 'github', alias: 'maintainer', status: 'ready', at, limits: null },
  ].map(p => ({ ...p, selected: true }));
  const profiles = [...selections, { provider: 'codex', alias: 'personal', at, status: 'ready', selected: false,
    limits: { used_percent: 21, window_minutes: 300, resets_at: '2026-01-01T02:00:00.000Z' } }];
  return { schema: 1, demo: true, selections, profiles, jobs: [
    { ...base, id: 'dashboard-review', status: 'check before resume' },
    { ...base, id: 'update-docs', status: 'selection changed', aligned: false, alias: 'personal', next: 'verify', changed: 0 },
    { ...base, id: 'release-check', status: 'reconcile', effect: 'pending', next: 'reconcile', changed: 1 },
  ] };
}

function demoReport() {
  const scan = summarize(demoSnapshot());
  const at = scan.captured_at;
  const t = { id: 'clear-handoffs', focus: 'approvals', metric: 'attention', pin: null, started: at,
    cases: ['blocked', 'retried', 'permitted'].map(id => ({ id, sha256: digest(id) })),
    runs: [], signer: null, followups: null, decision: null, decided: null, restored: null };
  for (const [i, c] of t.cases.entries()) {
    for (const arm of i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
      const base = arm === 'baseline';
      t.runs.push({ arm, case: c.id, outcome: 'accepted', actual: c.sha256, seconds: base ? 140 : 80,
        elapsed: base ? 400 : 380, corrections: base ? 2 : 1, retries: 0, cost_micros: base ? 130000 : 120000,
        recovered: null, incident: 'none', at });
    }
  }
  if (!validTrial(t)) throw new Error('Invalid development review example');
  const decisions = { schema_version: 1, state: 'available', blocked: 6,
    categories: { github_write: 4, git_write: 2, protected_branch: 0, invariant: 0, secret: 0, consent: 0, other: 0 },
    coverage: { audit_events: 40, shell_events: 28, edit_events: 12, timing_events: 16, post_edit_events: 12, status: 'observed' },
    limitations: ['Example events only. A block does not establish a distinct human decision.'] };
  return review({ state: { trials: [t], history: [] }, scan, decisions, work: demoWork(), now: Date.parse(at) });
}
module.exports = { demoWork, demoReport };
