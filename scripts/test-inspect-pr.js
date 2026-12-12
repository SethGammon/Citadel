#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { join } = require('node:path');
const { checkResult, demo, inspect, optionsFor, readPullRequest, render } = require('./inspect-pr');

const url = 'https://github.com/owner/project/pull/42';
const pr = demo();
const opts = optionsFor(['--pr', url, '--expect-head', pr.headRefOid.toUpperCase(), '--require-check', 'Checkout journey']);
assert.equal(opts.expected, pr.headRefOid);
for (const args of [
  [], ['--pr', url, '--demo'], ['--pr', url, '--pr', url], ['--pr', url + '?foo'],
  ['--pr', url.replace('github.com', 'github.com.example.org')], ['--pr', url.replace('owner', '..')],
  ['--pr', url.replace('project', '..')], ['--pr', url.replace('42', '0')], ['--pr', url + '/files'],
  ['--demo', '--expect-head', 'abc1234'], ['--demo', '--require-check', '\n'], ['--unknown'],
]) assert.throws(() => optionsFor(args));

let calls = 0;
const answer = (pullRequest, errors) => ({ status: 0, stdout: JSON.stringify({ data: { repository: { pullRequest } }, errors }) });
const live = readPullRequest(opts.match, (command, args, options) => {
  ++calls;
  assert.equal(command, 'gh');
  assert.deepEqual(args.slice(0, 4), ['api', '--hostname', 'github.com', 'graphql']);
  assert.match(args[5], /^query=query Inspect/);
  assert.doesNotMatch(args[5], /\bmutation\b/i);
  assert.deepEqual(args.slice(-6), ['-f', 'owner=owner', '-f', 'repo=project', '-F', 'number=42']);
  assert(!options.shell);
  return answer({ ...pr, url });
});
assert.equal(calls, 1);
assert.equal(live.url, url);
for (const bad of [answer(null), answer({ ...pr, url: url + '1' }), answer(live, [{}]),
  { status: 1, stderr: 'secret' }, { status: 0, stdout: 'secret' }, { error: { code: 'ENOENT' } }]) {
  assert.throws(() => readPullRequest(opts.match, () => bad), error => !error.message.includes('secret'));
}

const report = inspect(live, opts);
assert.equal(report.head.sha, pr.headRefOid);
assert.equal(report.merge.sha, pr.mergeCommit.oid);
assert.deepEqual(report.head.checks.map(c => c.result), ['passed', 'passed']);
assert.deepEqual(report.merge.checks.map(c => c.result), ['passed', 'skipped']);
assert.match(report.unmet[0], /merge commit.*skipped/);
assert.match(render(report), /1 passed, 1 skipped/);
assert.match(render(report), /deployment were not checked/);
assert.deepEqual(inspect(pr, { ...opts, required: 'Build' }).unmet, []);
assert.match(inspect(pr, { required: 'Absent' }).unmet[0], /missing/);
assert.match(inspect(pr, { expected: 'b'.repeat(40) }).next, /Head changed/);
assert.throws(() => inspect({ ...pr, headRefOid: 'c'.repeat(40) }, opts), /current PR head/);

const open = inspect({ ...pr, state: 'OPEN', isDraft: true }, opts);
assert.equal(open.merge, null);
assert.deepEqual(open.unmet, []);
assert.equal(open.draft, true);
assert.match(inspect({ ...pr, state: 'CLOSED' }, opts).next, /without merging/);
assert.match(inspect({ ...pr, mergeCommit: null }, opts).next, /incomplete/);
assert.match(inspect({ ...pr, mergeCommit: null }, {}).next, /Locate/);

const contexts = pr.mergeCommit.statusCheckRollup.contexts;
contexts.nodes[1].conclusion = 'SUCCESS';
assert.deepEqual(inspect(pr, opts).unmet, []);
contexts.pageInfo.hasNextPage = true;
assert.match(inspect(pr, opts).next, /incomplete/);
contexts.pageInfo.hasNextPage = false;
contexts.totalCount++;
assert.match(inspect(pr, opts).next, /incomplete/);
contexts.nodes.push(contexts.nodes[1]);
assert.match(inspect(pr, opts).next, /ambiguous/);
contexts.nodes[2] = null;
const hidden = inspect(pr, { required: 'Build' });
assert.equal(hidden.merge.complete, false);
assert.match(hidden.unmet[0], /incomplete/);
assert.match(render(hidden), /unreadable/);
pr.mergeCommit.statusCheckRollup = null;
assert.match(inspect(pr, opts).next, /incomplete/);
assert.match(render(inspect(pr, {})), /no visible checks/);

const run = { __typename: 'CheckRun', name: 'Build', status: 'COMPLETED' };
for (const [conclusion, result] of [
  ['NEUTRAL', 'neutral'], ['CANCELLED', 'failed'], ['TIMED_OUT', 'failed'], ['SKIPPED', 'skipped'],
  ['FAILURE', 'failed'], ['UNRECOGNIZED', 'unknown'], [null, 'unknown'],
]) assert.equal(checkResult({ ...run, conclusion }).result, result);
assert.equal(checkResult({ ...run, status: 'IN_PROGRESS', conclusion: 'SUCCESS' }).result, 'pending');
assert.equal(checkResult({ ...run, name: 'fake\u001b[0m', conclusion: 'SUCCESS' }).result, 'unknown');
assert.equal(checkResult({ __typename: 'StatusContext', context: 'CI', state: 'ERROR' }).result, 'failed');
assert.equal(checkResult(null).result, 'unknown');

function cli(...args) {
  return spawnSync(process.execPath, [join(__dirname, 'inspect-pr.js'), ...args], { encoding: 'utf8', env: { ...process.env, PATH: '' } });
}
const offline = cli('--demo', '--json');
assert.equal(offline.status, 0, offline.stderr);
assert.equal(JSON.parse(offline.stdout).demo, true);
assert.equal(cli('--demo', '--require-check', 'Checkout journey').status, 2);
assert.equal(cli('--demo', '--expect-head', '0'.repeat(40)).status, 2);
assert.equal(cli('--pr', 'x').status, 1);
assert.equal(cli('--help').status, 0);
console.log('PR inspection passed: read-only transport, head binding, separate merge checks, partial evidence, demo and exit codes.');
