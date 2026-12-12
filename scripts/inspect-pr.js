#!/usr/bin/env node
'use strict';

const { spawnSync } = require('node:child_process');

// One read, scoped to the supplied PR. Never use the caller's checkout as the PR head.
const query = `query Inspect($owner: String!, $repo: String!, $number: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      url state isDraft headRefOid
      commits(last: 1) { nodes { commit { ...Revision } } }
      mergeCommit { ...Revision }
    }
  }
}
fragment Revision on Commit {
  oid
  statusCheckRollup {
    state
    contexts(first: 100) {
      totalCount
      pageInfo { hasNextPage }
      nodes {
        __typename
        ... on CheckRun { name status conclusion }
        ... on StatusContext { context state }
      }
    }
  }
}`;

const { parseArgs } = require('node:util');

const usage = [
  'node scripts/inspect-pr.js --demo',
  'node scripts/inspect-pr.js --pr https://github.com/OWNER/REPO/pull/NUMBER',
  '  [--expect-head FULL_SHA] [--require-check "Exact name"] [--json]',
  '',
  'Read-only. The live command requires gh authenticated to github.com.',
  'Exit 0 for a report, 1 on error, 2 for an unmet explicit check or head requirement.',
].join('\n');

const sha = /^[0-9a-f]{40}$/i;
const prUrl = /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9_.-]+)\/pull\/([1-9]\d*)\/?$/i;
const unsafe = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

function optionsFor(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    pr: { type: 'string' }, demo: { type: 'boolean' }, json: { type: 'boolean' },
    'expect-head': { type: 'string' }, 'require-check': { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return values;
  const names = tokens.filter(t => t.kind === 'option').map(t => t.name);
  if (new Set(names).size !== names.length) throw new Error('Supply each option once.');
  const match = prUrl.exec(values.pr || '');
  if (values.demo ? values.pr !== undefined : !match || ['.', '..'].includes(match[2]) || +match[3] > 2147483647) {
    throw new Error('Use --demo or a full github.com pull request URL with --pr.');
  }
  const expected = values['expect-head'];
  const required = values['require-check'];
  if (expected !== undefined && !sha.test(expected)) throw new Error('Expected a full 40-digit hexadecimal head SHA.');
  if (required !== undefined && (!required.trim() || unsafe.test(required))) throw new Error('Expected a check name.');
  return { ...values, required, expected: expected?.toLowerCase(), match };
}

function readPullRequest(match, run = spawnSync) {
  const [, owner, repo, number] = match;
  const response = run('gh', [
    'api', '--hostname', 'github.com', 'graphql', '-f', 'query=' + query,
    '-f', 'owner=' + owner, '-f', 'repo=' + repo, '-F', 'number=' + number,
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
  if (response.error?.code === 'ENOENT') throw new Error('Install GitHub CLI (gh) or try --demo.');
  if (response.error || response.status !== 0) {
    throw new Error('GitHub lookup failed. Check the URL, connection and gh auth status for github.com.');
  }
  let result;
  try { result = JSON.parse(response.stdout); } catch { throw new Error('Invalid response from GitHub.'); }
  const pr = result?.data?.repository?.pullRequest;
  if (result?.errors?.length || pr?.url?.toLowerCase() !== match[0].replace(/\/$/, '').toLowerCase()) {
    throw new Error('GitHub did not confirm this PR. Check access and the canonical repository URL.');
  }
  return pr;
}

function checkResult(node) {
  const run = node?.__typename === 'CheckRun';
  const status = node?.__typename === 'StatusContext';
  const name = run ? node.name : status ? node.context : null;
  if (typeof name !== 'string' || !name.trim() || unsafe.test(name)) return { name: null, result: 'unknown' };
  const outcome = run && node.status === 'COMPLETED' ? node.conclusion : run ? node.status : node.state;
  let result = 'unknown';
  if (outcome === 'SUCCESS' && (!run || node.status === 'COMPLETED')) result = 'passed';
  else if (outcome === 'SKIPPED') result = 'skipped';
  else if (outcome === 'NEUTRAL') result = 'neutral';
  else if (['PENDING', 'EXPECTED', 'QUEUED', 'REQUESTED', 'IN_PROGRESS', 'WAITING'].includes(outcome)) result = 'pending';
  else if (['ERROR', 'FAILURE', 'ACTION_REQUIRED', 'CANCELLED', 'TIMED_OUT', 'STARTUP_FAILURE', 'STALE'].includes(outcome)) result = 'failed';
  return { name, result };
}

function revision(commit) {
  if (!sha.test(commit?.oid)) return null;
  const { state, contexts } = commit.statusCheckRollup || {};
  const nodes = Array.isArray(contexts?.nodes) ? contexts.nodes : [];
  const checks = nodes.map(checkResult);
  const complete = Array.isArray(contexts?.nodes) && contexts.pageInfo?.hasNextPage === false
    && contexts.totalCount === checks.length && checks.every(check => check.name !== null);
  return {
    sha: commit.oid.toLowerCase(), complete, checks,
    rollup: ['SUCCESS', 'FAILURE', 'ERROR', 'EXPECTED', 'PENDING'].includes(state) ? state : 'UNKNOWN',
  };
}

function inspect(pr, { expected, required }) {
  const head = revision(pr.commits?.nodes?.[0]?.commit);
  if (!head || head.sha !== pr.headRefOid?.toLowerCase() || !['OPEN', 'MERGED', 'CLOSED'].includes(pr.state)) {
    throw new Error('Cannot confirm the current PR head and state. Refresh the PR and retry.');
  }
  // An open PR may have a synthetic test merge. Only a merged PR has a landed revision.
  const merged = pr.state === 'MERGED';
  const merge = merged ? revision(pr.mergeCommit) : null;
  const target = merged ? merge : head;
  const scope = merged ? 'merge commit' : 'PR head';
  const concerns = [];
  const unmet = [];
  if (expected && expected !== head.sha) unmet.push('Head changed. Review the new PR head before relying on prior approval.');
  if (required) {
    const named = target?.checks.filter(c => c.name === required) || [];
    if (!target?.complete || named.length !== 1 || named[0].result !== 'passed') {
      const reason = !target?.complete ? 'incomplete evidence' : named.length > 1 ? 'ambiguous name' : named[0]?.result || 'missing';
      unmet.push('Verify "' + required + '" on the ' + scope + ' (' + reason + ').');
    }
  }
  if (pr.state === 'CLOSED') concerns.push('Closed without merging. Confirm where the change went.');
  if (!target) concerns.push('Locate the merge commit before using any head checks as evidence.');
  else {
    if (!target.complete || !target.checks.length) concerns.push('Inspect GitHub for missing or incomplete checks on the ' + scope + '.');
    if (target.checks.some(c => c.result === 'failed') || ['FAILURE', 'ERROR'].includes(target.rollup)) {
      concerns.push('Investigate failing checks on the ' + scope + '.');
    }
    if (target.checks.some(c => c.result === 'pending') || ['EXPECTED', 'PENDING'].includes(target.rollup)) {
      concerns.push('Wait for checks on the ' + scope + ' and inspect again.');
    }
    const gap = target.checks.find(c => c.name && c.name !== required && ['skipped', 'neutral', 'unknown'].includes(c.result));
    if (gap) concerns.push('Verify "' + gap.name + '" on the ' + scope + ' before relying on it.');
    if (target.rollup === 'UNKNOWN' && target.complete) concerns.push('Confirm the check rollup on GitHub.');
  }
  const next = unmet[0] || concerns[0] || (merged
    ? 'Confirm which build is running in the target environment.'
    : 'Review the diff and required approvals on this head.');
  return { url: pr.url, state: pr.state, draft: Boolean(pr.isDraft), head, merge,
    expectedHead: expected || null, requiredCheck: required || null, unmet, concerns, next };
}

function render(report) {
  const lines = ['Citadel  /  ' + (report.demo ? 'Offline example  /  ' : '') + report.state + (report.draft ? ' (draft)' : '')];
  if (!report.demo) lines.push(report.url);
  for (const [label, rev] of [['PR head', report.head], ['Merge', report.merge]]) {
    if (!rev) {
      if (report.state === 'MERGED') lines.push('Merge     unknown');
      continue;
    }
    const counts = Object.create(null);
    for (const { result } of rev.checks) counts[result] = (counts[result] || 0) + 1;
    const summary = Object.entries(counts).map(([result, count]) => count + ' ' + result).join(', ');
    lines.push(label.padEnd(10) + rev.sha.slice(0, 12) + '   ' + (summary || 'no visible checks') + (rev.complete ? '' : ' (incomplete)'));
    const gaps = rev.checks.filter(c => c.result !== 'passed');
    for (const check of gaps.slice(0, 5)) lines.push('          ' + check.result + '  ' + (check.name ?? '(unreadable)'));
    if (gaps.length > 5) lines.push('          +' + (gaps.length - 5) + ' more. See --json.');
  }
  if (report.expectedHead) lines.push('Expected  ' + report.expectedHead);
  if (report.requiredCheck) lines.push('Required  ' + report.requiredCheck);
  const other = [...report.unmet, ...report.concerns].filter(line => line !== report.next);
  lines.push('', 'Next  ' + report.next, ...other.map(line => '      ' + line), '', 'Review approval and deployment were not checked.');
  return lines.join('\n');
}

function demo() {
  const revision = (oid, conclusion) => ({
    oid, statusCheckRollup: { state: 'SUCCESS', contexts: {
      pageInfo: { hasNextPage: false }, totalCount: 2,
      nodes: [
        { __typename: 'StatusContext', context: 'Build', state: 'SUCCESS' },
        { __typename: 'CheckRun', name: 'Checkout journey', status: 'COMPLETED', conclusion },
      ],
    } },
  });
  const head = revision('a1b2c3d4'.repeat(5), 'SUCCESS');
  return { state: 'MERGED', url: null, headRefOid: head.oid, commits: { nodes: [{ commit: head }] },
    mergeCommit: revision('f3e2d1c0'.repeat(5), 'SKIPPED') };
}

function main(args) {
  const options = optionsFor(args);
  if (options.help) return console.log(usage);
  const pr = options.demo ? demo() : readPullRequest(options.match);
  const report = { demo: Boolean(options.demo), ...inspect(pr, options) };
  console.log(options.json ? JSON.stringify(report, null, 2) : render(report));
  if (report.unmet.length) process.exitCode = 2;
}

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (error) {
    console.error('Citadel  /  ' + error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkResult, demo, inspect, optionsFor, readPullRequest, render };
