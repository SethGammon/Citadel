#!/usr/bin/env node
'use strict';

// Commands below are test payloads for the gate. Never send them to a shell.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { terminalHandoff, readDecisionSummary } = require('../core/hooks/decision-guidance');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-decisions-'));
const local = (...names) => path.join(temp, ...names);
const log = name => local('.planning', 'telemetry', name + '.jsonl');
const canary = 'PRIVATE_SENTINEL';
const clean = value => {
  assert.ok(!JSON.stringify(value).includes(canary), 'sensitive marker leaked');
};
const run = (hook, payload, ui = false, adapter = false) => {
  const script = path.resolve(__dirname, '../hooks_src', (adapter ? 'codex-adapter' : hook) + '.js');
  const result = spawnSync(process.execPath, adapter ? [script, hook] : [script], {
    cwd: temp, encoding: 'utf8', input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    env: { ...process.env, CLAUDE_PROJECT_DIR: temp, CLAUDE_PLUGIN_DATA: local('.claude'), CITADEL_UI: String(ui) },
    timeout: 15000,
  });
  assert.ifError(result.error);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
};
const bash = command => ({ cwd: temp, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
const gate = (command, ui = false, adapter = false) => run('external-action-gate', bash(command), ui, adapter);

function checkDenials() {
  const marker = local('.claude', 'consent-onetime-externalActions.json');
  const config = local('.claude', 'harness.json');
  fs.mkdirSync(local('.claude'));
  const policy = { externalActions: { soft: ['gh pr create'], protectedBranches: [canary] } };
  fs.writeFileSync(config, JSON.stringify({ policy, consent: { externalActions: 'always-ask' } }));
  fs.writeFileSync(marker, JSON.stringify({ category: 'externalActions', timestamp: new Date().toISOString() }));
  const snapshot = [marker, config].map(p => fs.readFileSync(p, 'utf8'));
  const command = 'gh api --method PATCH records/' + canary + ' --field body=' + canary;
  const first = gate(command);
  assert.equal(first.status, 2);
  assert.equal(first.stdout, '');
  assert.match(first.stderr, /Chat approval cannot unlock it[\s\S]*Do not retry/);
  assert.match(first.stderr, /private preview[\s\S]*read-only check/);
  assert.doesNotMatch(first.stderr, /until confirmed|grantOneTimeAllow/);
  assert.deepEqual(gate(command), first);
  clean(first);
  const structured = gate(command, true);
  assert.equal(structured.status, 2);
  clean(structured);
  assert.deepEqual(JSON.parse(structured.stdout).data, {
    label: 'gh api (mutating)', tier: 'hard', chat_approval: false, retry: false, next: 'owner_review', verify: 'read_back',
  });
  const codex = gate(command, false, true);
  assert.equal(codex.status, 2);
  assert.match(codex.stderr, /Do not retry/);
  clean(codex);
  clean(terminalHandoff(canary));
  for (const input of [
    'gh pr merge ' + canary, 'git push origin --delete ' + canary,
    'git commit --no-verify -m ' + canary, 'cat .env ' + canary,
  ]) {
    const result = gate(input, true);
    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).data.retry, false);
    clean(result);
  }
  const malformed = run('external-action-gate', '!!' + canary);
  assert.equal(malformed.status, 2);
  clean(malformed);
  clean(fs.readFileSync(log('hook-errors'), 'utf8'));
  assert.deepEqual([marker, config].map(p => fs.readFileSync(p, 'utf8')), snapshot);
  assert.equal(gate('git push origin topic').status, 0);
  assert.equal(gate('gh pr create').status, 0);
  assert.ok(!fs.existsSync(marker));
  assert.equal(gate('gh pr create').status, 2);
  const summary = readDecisionSummary(temp);
  assert.equal(summary.blocked, 9);
  assert.deepEqual(summary.categories, {
    github_write: 5, git_write: 0, protected_branch: 1, invariant: 1, secret: 1, consent: 1, other: 0,
  });
}

function checkCoverage() {
  assert.equal(run('governance', bash('echo ' + canary), false, true).status, 0);
  const before = readDecisionSummary(temp);
  assert.equal(before.coverage.shell_events, 1);
  assert.equal(before.coverage.edit_events, 0);
  assert.equal(before.coverage.post_edit_events, null);
  assert.equal(before.coverage.status, 'unconfirmed');
  assert.equal(before.state, 'partial');
  clean(before);
  const target = canary + '.txt';
  const event = {
    cwd: temp, tool_name: 'apply_patch', hook_event_name: 'PreToolUse',
    tool_input: { command: '*** Begin Patch\n*** Add File: ' + target + '\n+hello\n*** End Patch\n' },
  };
  assert.equal(run('governance', event, false, true).status, 0);
  assert.equal(readDecisionSummary(temp).coverage.status, 'unconfirmed');
  fs.writeFileSync(local(target), 'hello\n');
  assert.equal(run('post-edit', { ...event, hook_event_name: 'PostToolUse' }, false, true).status, 0);
  const after = readDecisionSummary(temp);
  assert.equal(after.state, 'available');
  assert.deepEqual(after.coverage, {
    audit_events: 2, shell_events: 1, edit_events: 1, timing_events: 1, post_edit_events: 1, status: 'observed',
    local_codex: 'absent',
  });
  clean(after);
}

function checkSampling() {
  const now = Date.now();
  const timestamp = new Date(now).toISOString();
  const file = log('hook-errors');
  const record = { timestamp, hook: 'external-action-gate', action: 'blocked', detail: 'git push: ' + canary };
  const rows = [record, { ...record, action: 'first-encounter' }, { ...record, detail: 'delete protected branch ' + canary },
    { ...record, detail: canary }, { ...record, hook: canary }, { ...record, schema: 2 },
    { ...record, timestamp: new Date(now - 86400001).toISOString() },
    { ...record, timestamp: new Date(now + 1).toISOString() }];
  const raw = rows.map(r => JSON.stringify(r)).join('\r\n') + '\n{' + canary;
  fs.writeFileSync(file, raw);
  const read = () => readDecisionSummary(temp, { now });
  const result = read();
  clean(result);
  assert.equal(result.state, 'partial');
  assert.equal(result.blocked, 4);
  assert.deepEqual(result.categories, {
    github_write: 0, git_write: 1, protected_branch: 1, invariant: 0, secret: 0, consent: 1, other: 1,
  });
  assert.equal(result.sources.decisions.invalid_lines, 3);
  assert.equal(fs.readFileSync(file, 'utf8'), raw);
  fs.writeFileSync(file, (JSON.stringify(record) + '\n').repeat(2050));
  assert.equal(read().blocked, 2048);
  assert.equal(read().sources.decisions.truncated, true);
  fs.writeFileSync(file, 'x'.repeat(300000) + '\n' + JSON.stringify(record));
  assert.equal(read().blocked, 1);
  assert.equal(read().sources.decisions.truncated, true);
  fs.writeFileSync(file, 'x'.repeat(300000) + '\n');
  assert.equal(read().blocked, null);
  assert.equal(read().sources.decisions.truncated, true);
  fs.writeFileSync(file, canary);
  assert.equal(read().blocked, null);
  assert.equal(read().sources.decisions.state, 'unreadable');
  fs.renameSync(file, local('target'));
  fs.linkSync(local('target'), file);
  assert.equal(read().sources.decisions.state, 'unreadable');
  assert.equal(read().sources.decisions.invalid_lines, 0);
  fs.unlinkSync(file);
  fs.mkdirSync(file);
  assert.equal(read().blocked, null);
  clean(read());
}

try {
  const missing = readDecisionSummary(temp);
  assert.equal(missing.state, 'missing');
  assert.equal(missing.blocked, null);
  assert.equal(missing.categories.github_write, null);
  assert.deepEqual(fs.readdirSync(temp), []);
  checkDenials();
  checkCoverage();
  checkSampling();
  const settings = path.join(temp, '.codex', 'hooks.json');
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  const hook = matcher => ({ matcher, hooks: [{ command: 'node codex-adapter.js ' + canary }] });
  for (const [matchers, expected] of [[['Edit|Write'], 'legacy'], [['apply_patch'], 'apply_patch'],
    [['Edit|Write', 'apply_patch'], 'mixed'], [['Bash'], 'other']]) {
    fs.writeFileSync(settings, JSON.stringify({ hooks: { PreToolUse: matchers.map(hook) } }));
    const sample = readDecisionSummary(temp);
    assert.equal(sample.coverage.local_codex, expected);
    clean(sample);
  }
  fs.writeFileSync(settings, '{');
  assert.equal(readDecisionSummary(temp).coverage.local_codex, 'unreadable');
  console.log('Decision guidance, consent, synthetic Codex edit routing and bounded local counts passed.');
} finally {
  if (path.dirname(temp) === path.resolve(os.tmpdir()) && path.basename(temp).startsWith('citadel-decisions-')) {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
