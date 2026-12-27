#!/usr/bin/env node

'use strict';

const assert = require('assert');
const path = require('path');

const claudeRuntime = require(path.join(__dirname, '..', 'runtimes', 'claude-code'));

assert.equal(claudeRuntime.runtime.id, 'claude-code', 'runtime id should be claude-code');
assert.equal(claudeRuntime.guidance.target.filePath, 'CLAUDE.md', 'Claude runtime guidance should target CLAUDE.md');
assert.equal(typeof claudeRuntime.installClaudeHooks, 'function', 'Claude runtime should expose hook installer');
assert.equal(typeof claudeRuntime.sessionTokens.readSessionTokens, 'function', 'Claude runtime should expose session token reader');
assert.equal(
  claudeRuntime.sessionTokens.normalizeModel('claude-opus-4-6-20250514'),
  'claude-opus-4-6',
  'Claude runtime should normalize dated model ids'
);
assert(claudeRuntime.sessionTokens.getPricing('claude-sonnet-4-6').input > 0, 'Claude runtime pricing should load');

// Token data is looked up in the folder Claude Code writes transcripts to.
function sessionsDirFor(projectDir) {
  const previous = process.env.CLAUDE_PROJECT_DIR;
  process.env.CLAUDE_PROJECT_DIR = projectDir;
  try {
    return claudeRuntime.sessionTokens.getSessionsDir();
  } finally {
    if (previous === undefined) delete process.env.CLAUDE_PROJECT_DIR;
    else process.env.CLAUDE_PROJECT_DIR = previous;
  }
}

assert.equal(
  path.basename(sessionsDirFor('/no-such-root/my app_v1.2')),
  '-no-such-root-my-app-v1-2',
  'every non-alphanumeric character should become a dash, including the leading slash'
);
assert.equal(
  path.basename(sessionsDirFor('C:\\no-such-root\\my app')),
  'C--no-such-root-my-app',
  'Windows paths should follow the same rule'
);

assert.equal(
  path.basename(sessionsDirFor(`/no-such-root/${'a'.repeat(220)}`)),
  `-no-such-root-${'a'.repeat(186)}-10pe64`,
  'names over 200 characters should be cut and end with a hash of the path'
);

const previousConfigDir = process.env.CLAUDE_CONFIG_DIR;
process.env.CLAUDE_CONFIG_DIR = path.join('/no-such-root', 'claude-config');
assert.equal(
  sessionsDirFor('/no-such-root/app'),
  path.join('/no-such-root', 'claude-config', 'projects', '-no-such-root-app'),
  'CLAUDE_CONFIG_DIR should replace ~/.claude'
);
if (previousConfigDir === undefined) delete process.env.CLAUDE_CONFIG_DIR;
else process.env.CLAUDE_CONFIG_DIR = previousConfigDir;

console.log('claude runtime tests passed');
