'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'docs', 'index.html'), 'utf8');
const siteCss = fs.readFileSync(path.join(root, 'docs', 'site-system.css'), 'utf8');
const siteJs = fs.readFileSync(path.join(root, 'docs', 'site-system.js'), 'utf8');
const operation = fs.readFileSync(path.join(root, 'docs', 'operation-control.html'), 'utf8');
const optimizer = fs.readFileSync(path.join(root, 'docs', 'optimizer.html'), 'utf8');
const research = fs.readFileSync(path.join(root, 'docs', 'research.html'), 'utf8');
const evidence = fs.readFileSync(path.join(root, 'docs', 'evidence.html'), 'utf8');
const walkthrough = fs.readFileSync(path.join(root, 'docs', 'walkthrough.html'), 'utf8');
const contract = fs.readFileSync(path.join(root, 'docs', 'interactive-story-contract.md'), 'utf8');

const version = require('../package.json').version;
const skillCount = fs.readdirSync(path.join(root, 'skills')).filter(name =>
  fs.existsSync(path.join(root, 'skills', name, 'SKILL.md'))).length;
const hookCount = Object.keys(require('../hooks/hooks-template.json').hooks).length;
const commands = [
  `claude plugin marketplace add SethGammon/Citadel@v${version} --scope local`,
  'claude plugin install citadel@citadel-local --scope local',
  `codex plugin marketplace add SethGammon/Citadel --ref v${version}`,
  'codex plugin add citadel@citadel-local',
];
const read = name => fs.readFileSync(path.join(root, 'docs', name), 'utf8');
const guide = read('guide.html');
const recovery = read('assets/recovery.js');
const workbench = read('assets/workbench.js');
const pages = {
  'index.html': html, 'guide.html': guide, 'walkthrough.html': walkthrough,
  'research.html': research, 'evidence.html': evidence, 'optimizer.html': optimizer,
  'operation-control.html': operation, '404.html': read('404.html'),
};
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const plain = text => text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const section = (start, end) => html.slice(html.indexOf('id="' + start + '"'), html.indexOf('id="' + end + '"'));
const installation = section('install-section', 'skill-guide');
const inspector = section('inspect-pr', 'proof');
const story = section('product-story', 'do-demo');
const proof = section('proof', 'install-section');
const has = (source, ...values) => values.every(value => source.includes(value));
const ids = (source, ...names) => names.every(id => source.includes('id="' + id + '"'));
const copied = Object.fromEntries([...html.matchAll(/data-copy="([^"]+)"/g)].map(([, id]) => {
  const element = html.match(new RegExp('<(?:code|span) [^>]*id="' + id + '"[^>]*>([^<]+)<'));
  assert(element, 'Copy button points at missing command ' + id);
  return [id, element[1].trim()];
}));

function checkLinks() {
  for (const [file, source] of Object.entries(pages)) {
    const ids = [...source.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, file + ' has duplicate IDs');
    for (const [, href] of source.matchAll(/<(?:a|link|script|source|img|video|track)\b[^>]*?\s(?:href|src|poster)="([^"]+)"/gi)) {
      const link = new URL(href, 'https://local.invalid/Citadel/' + file);
      if (link.origin !== 'https://local.invalid') continue;
      assert(link.pathname.startsWith('/Citadel/'), file + ' escapes the project site via ' + href);
      const target = decodeURIComponent(link.pathname.slice('/Citadel/'.length)) || 'index.html';
      assert(fs.existsSync(path.join(root, 'docs', target)), file + ' missing ' + href);
      if (pages[target] && link.hash) {
        assert(pages[target].includes('id="' + decodeURIComponent(link.hash.slice(1)) + '"'), file + ' broken anchor ' + href);
      }
    }
  }
  return true;
}

// Re-run the experiment and compare the checked-in browser fixture byte for byte.
const trace = require('./build-site-trace').verify();
const { totals, cases } = trace;
assert.deepStrictEqual(cases.map(row => row.boundary), [
  'before_pending_write', 'after_pending_write', 'before_effect',
  'after_effect', 'before_completed_write', 'after_completed_write',
]);
const selected = cases.findIndex(row => row.boundary === 'after_effect');
const sample = cases[selected];
const options = [...story.matchAll(/<option([^>]*)>([^<]+)<\/option>/g)];
const decisions = { executed: 'Run once', blocked: 'Pause', skipped: 'Skip' };
const rows = [...walkthrough.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(m => plain(m[1]));
const sampleRows = ['Before saving intent', 'After saving intent', 'Before the action',
  'After the action', 'Before saving the result', 'After saving the result'];

// The offline inspector and both visible check tables must agree row by row.
const pr = require('./inspect-pr');
const { head, merge, concerns } = pr.inspect(pr.demo(), pr.optionsFor(['--demo']));
const visible = plain(inspector.replace(/data-after="([^"]+)">\?/g, '>$1').replace(/✓/g, ''));
const prLabels = result => result[0].toUpperCase() + result.slice(1);
const demoCommand = 'node scripts/inspect-pr.js --demo';
const scripts = [...html.matchAll(/<script [^>]*src="([^"?]+)/g)].map(m => m[1]);
const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m => m[1]);
const payload = [html, ...[...scripts, ...sheets].map(read)].join('');

const checks = [
  ['hero offers a direct run and install', /data-run[^>]*href="#product-story"/.test(html) && html.includes('href="#install-section"')],
  ['meaningful fallback without JavaScript', /<noscript>[\s\S]*?href="walkthrough.html"[\s\S]*?<\/noscript>/.test(story)],
  ['recovery loads only after its verified trace', scripts.includes('assets/recovery-trace.js') &&
    scripts.indexOf('assets/recovery-trace.js') < scripts.indexOf('assets/recovery.js') && scripts.includes('assets/workbench.js')],
  ['manual controls and all seven scenes are reachable', ids(story, 'op-back', 'op-forward', 'op-action', 'op-reset',
    'artifact-path', 'artifact-text', 'scene-name', 'scene-desc') &&
    [...story.matchAll(/<button data-frame="(\d+)"/g)].map(m => m[1]).join('') === '0123456'],
  ['playback can pause, waits for the interruption, and stops in a hidden tab', has(recovery, 'clearTimeout(timer)', 'step < 4', 'visibilitychange', 'document.hidden')],
  ['journal compares real checkpoints and both restart policies', ids(story, 'journal', 'cut-at', 'snapshot', 'hash-match', 'blind', 'protected') &&
    has(story, 'data-snapshot="before"', 'data-snapshot="after"') && has(recovery, 'trace.cases[selector.selectedIndex]', 'entry[snapshot]', 'row.blind.attemptsAfter', 'entry.attemptsAfter', 'recovery_execution')],
  ['six interruption choices start at the recorded post before confirmation', options.length === cases.length &&
    options.findIndex(m => m[1].includes('selected')) === selected && sample.citadel.before.length === 1 &&
    sample.citadel.before[0].state === 'pending' && sample.citadel.recovery_execution === 'blocked' &&
    sample.citadel.attemptsAfter === 1 && sample.blind.attemptsAfter === 2],
  ['interruption totals and scope match the source', has(plain(story), totals.blindDuplicates + ' duplicates on blind restart',
    totals.duplicates + ' duplicates with Citadel', totals.blocked + ' pauses', totals.trials + ' local trials',
    totals.boundaries + ' interruption points', '2 action types', '2 restart policies') &&
    has(story, 'experiment-operation-recovery.js', 'OPERATION_RECOVERY.md', 'EXPERIMENTS.md')],
  ['cart illustration discloses the counter and in-process faults', /illustrated/i.test(story) &&
    /counter/i.test(story) && /one process|in-process/i.test(story) && /fixed clock/i.test(story) && /power loss/i.test(walkthrough)],
  ['walkthrough outcomes agree with each interruption', cases.every((row, i) => rows.includes(
    [sampleRows[i], row.blind.attemptsAfter > 1 ? 'Duplicate' : 'Run once', decisions[row.citadel.recovery_execution]].join(' ')))],
  ['local playground supports a request, alternatives, handoff and fresh session', ids(html, 'preview-form', 'preview-agent', 'cmd-input', 'choices',
    'route-info', 'plan-steps', 'save-task', 'new-task', 'copy-task', 'task-copy') && has(workbench, 'route(text)', 'aria-pressed', 'preview-agent') && has(html, 'value="/do"', 'value="$citadel.do"') &&
    ['instant', 'skill', 'campaign', 'fleet'].every(key => html.includes('data-pool="' + key + '"'))],
  ['preview explains its limits and keeps input in the tab', /local preview/i.test(html) &&
    !/localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|\bfetch\s*\(|\.innerHTML\s*=/.test(payload) &&
    !/tokens to classify|~500 tokens/.test(html)],
  ['fleet has independent worktrees and a reversible discovery', has(html, 'wt-fleet-api', 'wt-fleet-components', 'wt-fleet-utils', 'FLEET.md') &&
    ids(html, 'share', 'fleet-reset', 'conflict-code') && workbench.includes('drawWave(0)')],
  ['PR inspector demo is reproducible from a source checkout', copied['inspect-demo'] === demoCommand && readme.includes(demoCommand) &&
    has(inspector, 'INSPECT_PR.md', 'source checkout', 'deployment') && /approval/i.test(inspector) && plain(walkthrough).includes(demoCommand)],
  ['PR example ties both check results to the correct commits', visible.includes('PR head ' + head.sha.slice(0, 8) + ' Merge ' + merge.sha.slice(0, 8)) &&
    rows.includes('Check PR head ' + head.sha.slice(0, 7) + ' Merge ' + merge.sha.slice(0, 7)) &&
    head.checks.length === merge.checks.length && head.checks.every((check, i) => {
      const other = merge.checks[i];
      const row = [check.name, prLabels(check.result), prLabels(other.result)].join(' ');
      return other.name === check.name && visible.includes(row) && rows.includes(row);
    })],
  ['success rollups still expose a skipped checkout check', head.rollup === 'SUCCESS' && merge.rollup === 'SUCCESS' &&
    rows.includes('Overall status Success Success') && concerns.some(text => text.includes('Checkout journey')) &&
    has(workbench, 'Checkout journey', 'dataset.after') && ids(inspector, 'inspect-toggle', 'pr-outcome')],
  ['matched steward study is distinct from the 15-PR replay', has(plain(proof), '45 of 45', 'disposable GitHub repositories',
    '106 failed', '315 stale', '14 branch updates', '59 CI waits', '15 simulated deployments') &&
    has(proof, 'CASE_STUDY_DEPLOY_STEWARD.md', 'archive/LAB_REPORT.md') && ids(proof, 'land', 'queue', 'landed')],
  ['missing verification breaks the tie without awarding a winner', ids(proof, 'operation-fork', 'codex-proof', 'evidence-toggle', 'verdict-proof') &&
    has(workbench, 'Verified tie', 'Insufficient evidence', 'Restore record') && !/wins|winner/i.test(workbench)],
  ['proof limits name deterministic agents, missing telemetry and outside tasks', has(plain(proof),
    '30/30', 'deterministic agents', 'unknown', 'outside tasks') && has(proof, 'GOLDEN_PATH.md', 'DASHBOARD_SPEC.md')],
  ['both install tabs match the package version and README commands', ['claude', 'codex'].every(runtime =>
    installation.includes('data-runtime="' + runtime + '"')) && commands.every(command => readme.includes(command) &&
      Object.values(copied).includes(command) && installation.includes(command))],
  ['source-only inspector is separate from plugin installation', !/git clone|--add-marketplace|setup --express|scripts\/(?:inspect-pr|install)\.js/.test(installation)],
  ['marketplace install explains hook activation', has(installation, '/do setup', '/reload-plugins', '/hooks')],
  ['both first requests preserve assertions and ask for verification', copied['first-request'].startsWith('/do ') &&
    copied['first-request-codex'] === copied['first-request'].replace(/^\/do/, '$citadel.do') &&
    has(copied['first-request'], 'failing test', 'existing assertions', 'Run the related tests')],
  ['visible copy feedback and manual fallback', has(workbench, 'navigator.clipboard.writeText(target.textContent.trim())',
    'Copy the selected command manually', 'Copied', 'ArrowLeft', 'ArrowRight') && siteCss.includes('.install-copy.is-copied')],
  ['guide separates handoff from campaign repair and continuation', has(guide, '/session-handoff', '$citadel.session-handoff',
    '/do operator', '$citadel.do operator', '/do continue', '$citadel.do continue', '.planning/campaigns/', 'CAMPAIGNS.md',
    'CLAUDE_INSTALLATION_GUIDE.md', 'CODEX_INSTALLATION_GUIDE.md') && ids(guide, 'permissions', 'remove')],
  ['all public surfaces use the shared system', Object.values(pages).every(page => has(page, 'site-system.css', 'site-system.js', 'site-nav', 'site-skip-link'))],
  ['native scrolling, keyboard escape and reduced motion', !/addEventListener\(['"]wheel| autofocus\b/.test(payload) &&
    siteJs.includes('Escape') && has(siteCss, 'prefers-reduced-motion: reduce', 'animation: none !important', ':focus-visible')],
  ['operation proof leads with the prospective runtime cell', operation.includes('Current proof · prospective v2') && operation.includes('1 / 3 passed') && operation.includes('$0.704256')],
  ['optimizer preserves the bounded pass and leads with the outside-authored failure', optimizer.includes('24</strong><span>outside-authored repositories') && optimizer.includes('VALID_EXTERNAL_BASELINE_OPEN') && optimizer.includes('LEARNED_VALUE_REQUIRED') && optimizer.includes('15.7% more measured GPU energy') && optimizer.includes('38.7%') && optimizer.includes('controller / direct Claude: 3 / 2 of 16')],
  ['research page separates bounded evidence from funded generalization', research.includes('Evidence ladder') && research.includes('≥95%') && research.includes('≥30%') && research.includes('38.7%') && research.includes('outside controller / Claude: 3 / 2 of 16') && research.includes('general production result: not demonstrated')],
  ['evidence page leads with the public-holdout baseline failure and exact open boundary', evidence.includes('Outside-authored work exposed the bottleneck.') && evidence.includes('3/16') && evidence.includes('2/16') && evidence.includes('38.7%') && evidence.includes('outside-authored production tasks with a valid strong baseline') && evidence.includes('npm run grant:verify')],
  ['walkthrough publishes video, disclosure, and transcript', walkthrough.includes('citadel-sentient-walkthrough.mp4') && walkthrough.includes('Synthetic narration is disclosed') && walkthrough.includes('Accessible transcript')],
  ['walkthrough dates the recordings and separates updates from original captions', walkthrough.includes('v1.3.0') && walkthrough.includes('public holdout study') && walkthrough.includes('summary and update') && walkthrough.includes('href="assets/application/citadel-sentient-walkthrough.vtt"') && walkthrough.includes('href="assets/application/walkthrough-narration.txt"') && !walkthrough.includes('Read the complete transcript')],
  ['local pages, anchors and assets resolve', checkLinks()],
  ['experience contract names all acceptance questions', (contract.match(/^\d+\. /gm) || []).length >= 7],
  ['public home copy contains no em dash', !html.slice(0, html.indexOf('</main>')).includes('—')],
  ['homepage HTML and all loaded CSS and JS are under 250 KiB uncompressed', Buffer.byteLength(payload) < 250 * 1024],
  ['catalog is searchable', ids(html, 'skill-search', 'skill-count') && html.includes('Skills · ' + skillCount + ' built in')],
  ['source catalog matches every skill', (html.match(/<li><a href="https:\/\/github.com\/SethGammon\/Citadel\/blob\/main\/skills\//g) || []).length === skillCount &&
    fs.readdirSync(path.join(root, 'skills')).every(name => !fs.existsSync(path.join(root, 'skills', name, 'SKILL.md')) || html.includes(`/skills/${name}/SKILL.md">/${name}</a>`))],
  ['source counts stay current', html.includes(`templates for ${hookCount} hook events`) && html.includes('four orchestrators') && html.includes('two runtimes')],
  ['shared art and type are shipped', ['keep.svg', 'sunrise.webp', 'observatory.webp', 'citadel-overview.png',
    'type/dm-sans-latin-wght-normal.woff2', 'type/newsreader-latin-wght-normal.woff2', 'type/newsreader-latin-wght-italic.woff2'].every(asset =>
    (html + siteCss + research).includes('assets/' + asset) && fs.statSync(path.join(root, 'docs', 'assets', asset)).size > 0)],
];

for (const [name, pass] of checks) {
  assert.equal(pass, true, name);
  console.log(`PASS ${name}`);
}

console.log(`Citadel site story contract passed: ${checks.length}/${checks.length}`);
