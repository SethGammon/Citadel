'use strict';

const crypto = require('node:crypto');
const { verifyExecutionReceipt } = require('../operations/receipts');
const { check, digest, readBytes } = require('./store');

// Pin a separately obtained public key. Never accept private keys or derive
// trust from a key supplied inside a receipt or an imported result directory.
function publicKeyFile(file) {
  const pem = readBytes(file, 1024).toString('utf8').trim().replaceAll('\r\n', '\n');
  check(/^-----BEGIN PUBLIC KEY-----\n[A-Za-z0-9+/=]+\n-----END PUBLIC KEY-----$/.test(pem), 'INVALID_VERIFIER');
  let key;
  try { key = crypto.createPublicKey(pem); } catch { check(false, 'INVALID_VERIFIER'); }
  check(key.asymmetricKeyType === 'ed25519' && key.export({ format: 'pem', type: 'spki' }).trim() === pem, 'INVALID_VERIFIER');
  return key.export({ format: 'der', type: 'spki' }).toString('base64');
}

function pinnedKey(value) {
  if (typeof value !== 'string' || value.length !== 60) return null;
  try {
    const key = crypto.createPublicKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'spki' });
    return key.asymmetricKeyType === 'ed25519' &&
      key.export({ format: 'der', type: 'spki' }).toString('base64') === value ? key : null;
  } catch { return null; }
}

function runId(t, row) {
  const freeze = row.arm === 'followup' ? t.decided : t.started;
  return 'run-' + digest(JSON.stringify([t.id, freeze, row.case, row.arm])).slice(0, 32);
}

// Compare the signed operation, assigned run, issue time and status as well
// as the signature. An accepted claim with a bad receipt is a safety stop.
function attest(t, row, file) {
  const bytes = readBytes(file, 1024 * 1024);
  let envelope;
  try { envelope = JSON.parse(bytes.toString('utf8')); } catch { return null; }
  const result = verifyExecutionReceipt(envelope, { publicKey: pinnedKey(t.signer) });
  if (result.status !== 'verified' || result.receipt_status !== 'passed') return null;
  const receipt = envelope.receipt;
  const freeze = row.arm === 'followup' ? t.decided : t.started;
  if (receipt.run_id !== runId(t, row) || !receipt.evidence_digests.length ||
    Date.parse(receipt.issued_at) < Date.parse(freeze) || Date.parse(receipt.issued_at) > Date.parse(row.at)) return null;
  return receipt.operation_digest.slice('sha256:'.length);
}

module.exports = { publicKeyFile, pinnedKey, runId, attest };
