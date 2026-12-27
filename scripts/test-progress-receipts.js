#!/usr/bin/env node
'use strict';

// Exercise the same receipt implementation as operation clients. All keys,
// receipts and workspaces below are disposable, in-process fixtures.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ops = require('../core/operations');
const { createProgress } = require('../core/progress');
const { publicKeyFile } = require('../core/progress/proof');
const { main } = require('./progress');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-progress-proofs-'));
const home = fs.mkdtempSync(path.join(root, 'home-'));
const pair = crypto.generateKeyPairSync('ed25519');
const unrelated = crypto.generateKeyPairSync('ed25519');
const publicFile = path.join(root, 'trusted.pem');
const dataFile = path.join(root, 'result.json');
const publicPem = pair.publicKey.export({ format: 'pem', type: 'spki' });
fs.writeFileSync(publicFile, publicPem);
const start = '2026-01-01T01:00:00.000Z';
const issuedAt = '2026-01-01T01:01:00.000Z';
let now = Date.parse(start);
const operation = {
  protocol_version: '0.1', kind: 'operation_spec', operation_id: 'operation-check',
  title: 'Check a change', objective_digest: ops.sha256Digest({ objective: 'check' }),
  step_ids: ['step-test'], policy_digests: [], created_at: start,
};
const cases = [{ id: 'proof', operation_digest: ops.sha256Digest(operation) }];
const row = { arm: 'baseline', case: 'proof', outcome: 'accepted', seconds: 10, elapsed: 20,
  corrections: 0, retries: 0, incident: 'none', cost_micros: null, recovered: null };

function envelope(id, overrides = {}) {
  const spec = overrides.operation || operation;
  const run = { protocol_version: '0.1', kind: 'operation_run', run_id: id, operation_id: spec.operation_id,
    spec_digest: ops.sha256Digest(spec), status: 'passed', started_at: start, completed_at: issuedAt,
    intent_ids: ['intent-check'], step_attempt_ids: ['attempt-check'] };
  const evidence = { protocol_version: '0.1', kind: 'evidence_envelope', evidence_id: 'evidence-test',
    run_id: run.run_id, step_attempt_id: 'attempt-check', evidence_type: 'test', status: 'passed',
    subject_digest: ops.requiredStepSubject(spec, 'step-test'), artifact_digest: ops.sha256Digest({ success: true }),
    recorded_at: issuedAt, redacted: true };
  const receipt = ops.createExecutionReceipt({ operation: spec, run, evidence: overrides.incomplete ? [] : [evidence],
    issuedAt: overrides.at || issuedAt, issuerId: 'issuer-fixture' });
  return overrides.unsigned ? ops.unsignedReceiptEnvelope(receipt) :
    ops.signExecutionReceipt(receipt, overrides.key || pair.privateKey);
}

async function run() {
  const project = fs.mkdtempSync(path.join(root, 'cli-'));
  const cli = async args => {
    let out = '';
    const stream = { write(s) { out += s; } };
    const status = await main([...args, '--json'], { home, cwd: project, now: () => now, io: { stdout: stream, stderr: stream } });
    assert.equal(status, 0, out);
    assert(!out.includes(publicPem.split('\n')[1]));
    return JSON.parse(out);
  };
  fs.writeFileSync(path.join(project, 'plan.json'), JSON.stringify(cases));
  const planned = await cli(['start', 'trusted', '--metric', 'attention', '--focus', 'accounts',
    '--plan', 'plan.json', '--public-key', publicFile]);
  assert.equal(planned.verifier, 'signed-receipt');
  assert.equal(new Set(planned.assignments.map(a => a.run_id)).size, 2);
  assert.equal(planned.next.run_id, planned.assignments[0].run_id);
  now = Date.parse(issuedAt);
  const original = envelope(planned.next.run_id);
  fs.writeFileSync(dataFile, JSON.stringify(original));
  const checked = await cli(['record', 'trusted', '--arm', 'baseline', '--case', 'proof', '--outcome', 'accepted',
    '--seconds', '10', '--elapsed', '20', '--corrections', '0', '--retries', '0', '--incident', 'none', '--artifact', dataFile]);
  assert.equal(checked.baseline.accepted, 1);
  assert.equal(checked.next.run_id, planned.assignments[1].run_id);
  fs.writeFileSync(path.join(project, 'runs.json'), JSON.stringify([{ ...row, arm: 'candidate' }]));
  fs.writeFileSync(path.join(project, 'candidate--proof.out'), JSON.stringify(original));
  const replay = await cli(['import', 'trusted', '--from', '.']);
  assert.equal(replay.verdict, 'stop');
  assert.equal(replay.candidate.accepted, 0);
  assert.equal(replay.candidate.incidents, 1);
  assert.equal(replay.next, null);

  for (const variant of [
    { unsigned: true }, { key: unrelated.privateKey }, { operation: { ...operation, title: 'A different task' } },
    { incomplete: true }, { at: '2026-01-01T02:00:00.000Z' }, { at: start }, { corrupt: true },
  ]) {
    now = Date.parse(issuedAt);
    const p = createProgress({ home, project: fs.mkdtempSync(path.join(root, 'trial-')), now: () => now });
    const t = p.start({ id: 'negative', focus: 'approvals', metric: 'cost', cases, signer: publicKeyFile(publicFile) });
    assert.throws(() => p.record(t.id, { ...row, actual: cases[0].operation_digest.slice(7) }), { code: 'INVALID_RUN' });
    const signed = envelope(t.next.run_id, variant);
    fs.writeFileSync(dataFile, variant.corrupt ? '{invalid' : JSON.stringify(signed));
    const invalid = p.record(t.id, { ...row, artifact: dataFile });
    assert.equal(invalid.verdict, 'stop', JSON.stringify(variant));
    assert.equal(invalid.baseline.accepted, 0);
    assert.equal(p.report().windows[0].incidents, 1);
  }
  fs.writeFileSync(publicFile, pair.privateKey.export({ format: 'pem', type: 'pkcs8' }));
  assert.throws(() => publicKeyFile(publicFile), { code: 'INVALID_VERIFIER' });
  console.log('Progress receipts passed: trusted key, assigned runs, wrong operation, freshness, unverified claims and replay.');
}

run().finally(() => fs.rmSync(root, { recursive: true, force: true })).catch(e => { console.error(e); process.exitCode = 1; });
