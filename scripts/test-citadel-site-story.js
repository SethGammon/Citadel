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
const installation = html.slice(html.indexOf('id="install-section"'), html.indexOf('<!-- Final CTA'));
const commands = [
  `claude plugin marketplace add SethGammon/Citadel@v${version} --scope local`,
  'claude plugin install citadel@citadel-local --scope local',
  `codex plugin marketplace add SethGammon/Citadel --ref v${version}`,
  'codex plugin add citadel@citadel-local',
  'node scripts/inspect-pr.js --demo',
];
const copied = [...html.matchAll(/data-copy="([^"]+)"/g)].map(([, id]) => {
  const element = html.match(`<(?:code|span) [^>]*id="${id}">([^<]+)<`);
  assert(element, `copy button points at missing command: ${id}`);
  return element[1];
});
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

function localLinksResolve(file, source) {
  const docsRoot = path.join(root, 'docs');
  const hrefs = [...source.matchAll(/href="([^"]+)"/g)].map(match => match[1]);
  return hrefs.every((href) => {
    if (/^(?:https?:|data:|mailto:)/.test(href) || href === '#') return true;
    const target = href.split('#')[0].split('?')[0];
    if (!target) return true;
    const resolved = path.resolve(path.dirname(path.join(docsRoot, file)), target);
    return resolved.startsWith(docsRoot) && fs.existsSync(resolved);
  });
}

const checks = [
  ['story section exists', html.includes('id="product-story"')],
  ['Operation Fork section exists', html.includes('id="operation-fork"') && html.includes('One objective. Two runtimes. One proof standard.')],
  ['Operation Fork demonstrates verified and missing evidence', html.includes('data-fork-mode="verified"') && html.includes('data-fork-mode="missing"') && html.includes('Insufficient evidence')],
  ['Operation Fork refuses manufactured winners', html.includes('Neither speed nor cost breaks the tie') && html.includes('cannot select a winner')],
  ['Operation Fork mobile comparison stacks', siteCss.includes('.operation-fork-runtimes { grid-template-columns: 1fr; }')],
  ['hero shows the first-success path', html.includes('href="#install-section">Get started') && html.includes('href="#product-story"') && html.includes('Copy the handoff into a new session')],
  ['feature links open the relevant scenario', ['campaign', 'fleet'].every(id => html.includes(`data-journey="${id}"`)) && html.includes('link.dataset.journey')],
  ['document uses native scrolling', siteCss.includes('body.site-home') && siteCss.includes('overflow-y: auto') && !html.includes('// Wheel interception')],
  ['native-scroll landing does not autofocus below the hero', !html.includes('// Focus input on load') && !html.includes('setTimeout(() => input.focus(), 100)')],
  ['custom scrollbar and progress rail are explicit', siteCss.includes('*::-webkit-scrollbar-thumb') && siteCss.includes('scrollbar-color:') && html.includes('site-scroll-progress')],
  ['campaign scenario exists', html.includes('data-story-scenario="campaign"')],
  ['review scenario exists', html.includes('data-story-scenario="review"')],
  ['fleet scenario exists', html.includes('data-story-scenario="fleet"')],
  ['evidence challenge exists', html.includes('data-story-scenario="evidence"') && html.includes('expected source absent')],
  ['deploy replay exists', html.includes('data-story-scenario="deploy"') && html.includes('waitingEvents: 59')],
  ['proof gallery contains bounded receipts', (html.match(/class="proof-card"/g) || []).length === 6 && (html.match(/Boundary:/g) || []).length >= 6],
  ['proof gallery links resolve from docs root', html.includes('href="GOLDEN_PATH.md"') && html.includes('href="DASHBOARD_SPEC.md"') && !html.includes('href="docs/GOLDEN_PATH.md"')],
  ['both install tabs match the package version and README commands', ['claude', 'codex'].every(runtime => installation.includes(`data-runtime="${runtime}"`)) && commands.every(command => readme.includes(command) && copied.includes(command) && installation.includes(command))],
  ['install separates source checkout from stable plugins', installation.includes('Source checkout only') && !/git clone|--add-marketplace|setup --express|scripts\/install\.js/.test(installation)],
  ['marketplace install explains hook activation', installation.includes('/do setup') && installation.includes('/reload-plugins') && installation.includes('/hooks')],
  ['clipboard uses visible commands and offers a manual fallback', html.includes('navigator.clipboard.writeText(target.textContent.trim())') && html.includes('Copy the selected command manually')],
  ['first request uses the selected plugin syntax', copied.includes('/do review README.md') && copied.includes('$citadel.do review README.md') && /data-runtime-path="codex" hidden>\s*<div class="final-cta-label">[^<]+<\/div>\s*<button[^>]+data-copy="first-request-codex"/.test(html)],
  ['handoff text and campaign continuation are distinct', installation.includes('/session-handoff') && installation.includes('Copy the handoff text') && installation.includes('registered campaign') && installation.includes('/do continue') && installation.includes('$citadel.do continue')],
  ['keyboard arrow navigation covers tablists', html.includes("['ArrowLeft', 'ArrowRight']")],
  ['copy controls have visible feedback', html.includes("button.classList.add('is-copied')") && siteCss.includes('.install-copy.is-copied') && html.includes("button.textContent = 'Copied'")],
  ['repository inspector exists', html.includes('aria-label="Repository state inspector"')],
  ['playback controls exist', ['story-prev', 'story-play', 'story-next', 'story-reset'].every(id => html.includes(`id="${id}"`))],
  ['fresh session step exists', html.includes('fresh process restored')],
  ['unknown evidence state exists', html.includes('production-source  UNKNOWN')],
  ['fleet worktrees exist', html.includes('wt-fleet-api') && html.includes('wt-fleet-components') && html.includes('wt-fleet-utils')],
  ['reduced motion is honored across the site', siteCss.includes('animation: none !important') && siteCss.includes("prefers-reduced-motion: reduce")],
  ['mobile story layout exists', siteCss.includes('.story-layout { grid-template-columns: 1fr; }')],
  ['mobile router choices use a readable grid', siteCss.includes('.generators { display: grid; grid-template-columns: 1fr 1fr;') && html.includes('data-pool="campaign"')],
  ['progressive complexity starts with do', html.indexOf('Start with <code>/do</code>') > 0 && html.indexOf('Start with <code>/do</code>') < html.indexOf('Run a fleet') && html.includes('/do &lt;request&gt;') && !html.includes('Most users stay at 1-2')],
  ['comparison reports the control and treatment in context', html.includes('106 failed attempts and 315 stale updates') && html.includes('CASE_STUDY_DEPLOY_STEWARD.md') && html.includes('disposable GitHub repositories')],
  ['preview avoids invented timing and token estimates', html.includes('Preview only') && !html.includes('~500 tokens') && !html.includes('tokens to classify')],
  ['all public surfaces use the shared system', [html, operation, optimizer, research, evidence, walkthrough].every(page => page.includes('site-system.css') && page.includes('site-system.js') && page.includes('site-nav'))],
  ['operation proof leads with the prospective runtime cell', operation.includes('Current proof · prospective v2') && operation.includes('1 / 3 passed') && operation.includes('$0.704256')],
  ['optimizer preserves the bounded pass and leads with the outside-authored failure', optimizer.includes('24</strong><span>outside-authored repositories') && optimizer.includes('VALID_EXTERNAL_BASELINE_OPEN') && optimizer.includes('LEARNED_VALUE_REQUIRED') && optimizer.includes('15.7% more measured GPU energy') && optimizer.includes('38.7%') && optimizer.includes('controller / direct Claude: 3 / 2 of 16')],
  ['research page separates bounded evidence from funded generalization', research.includes('Evidence ladder') && research.includes('≥95%') && research.includes('≥30%') && research.includes('38.7%') && research.includes('outside controller / Claude: 3 / 2 of 16') && research.includes('general production result: not demonstrated')],
  ['evidence page leads with the public-holdout baseline failure and exact open boundary', evidence.includes('Outside-authored work exposed the bottleneck.') && evidence.includes('3/16') && evidence.includes('2/16') && evidence.includes('38.7%') && evidence.includes('outside-authored production tasks with a valid strong baseline') && evidence.includes('npm run grant:verify')],
  ['walkthrough publishes video, disclosure, and transcript', walkthrough.includes('citadel-sentient-walkthrough.mp4') && walkthrough.includes('Synthetic narration is disclosed') && walkthrough.includes('Accessible transcript')],
  ['walkthrough dates the recordings and separates updates from original captions', walkthrough.includes('v1.3.0') && walkthrough.includes('public holdout study') && walkthrough.includes('summary and update') && walkthrough.includes('href="assets/application/citadel-sentient-walkthrough.vtt"') && walkthrough.includes('href="assets/application/walkthrough-narration.txt"') && !walkthrough.includes('Read the complete transcript')],
  ['all public local links resolve', [
    ['index.html', html], ['operation-control.html', operation],
    ['optimizer.html', optimizer], ['research.html', research], ['evidence.html', evidence], ['walkthrough.html', walkthrough]
  ].every(([file, source]) => localLinksResolve(file, source))],
  ['experience contract names all acceptance questions', (contract.match(/^\d+\. /gm) || []).length >= 7],
  ['public story copy contains no em dash', !html.slice(html.indexOf('<main '), html.indexOf('id="proof"')).includes('—')],
  ['fallback documentation links are real', html.includes('href="CAMPAIGNS.md"') && html.includes('href="CLAUDE_INSTALLATION_GUIDE.md"')],
  ['public skill count is current', html.includes(`Skills · ${skillCount} built in`)],
  ['public proof and install copy contains no em dash', !html.slice(html.indexOf('id="proof"'), html.indexOf('</main>')).includes('—')],
  ['homepage payload remains under declared 250KB source budget', Buffer.byteLength(html + siteCss + siteJs, 'utf8') < 250 * 1024],
  ['source catalog matches every skill', (html.match(/<li><a href="https:\/\/github.com\/SethGammon\/Citadel\/blob\/main\/skills\//g) || []).length === skillCount &&
    fs.readdirSync(path.join(root, 'skills')).every(name => !fs.existsSync(path.join(root, 'skills', name, 'SKILL.md')) || html.includes(`/skills/${name}/SKILL.md">/${name}</a>`))],
  ['source counts stay current', html.includes(`templates for ${hookCount} hook events`) && html.includes('four orchestrators') && html.includes('two runtimes')],
  ['shared art and type are shipped', ['keep.svg', 'sunrise.webp', 'observatory.webp', 'citadel-overview.png', 'type/dm-sans-latin-wght-normal.woff2', 'type/newsreader-latin-wght-normal.woff2', 'type/newsreader-latin-wght-italic.woff2'].every(asset =>
    (html + siteCss).includes('assets/' + asset) && fs.statSync(path.join(root, 'docs', 'assets', asset)).size > 0)],
  ['all home anchors target an existing section', [...html.matchAll(/href="#([^"]+)"/g)].every(([, id]) => html.includes(`id="${id}"`))]
];

for (const [name, pass] of checks) {
  assert.equal(pass, true, name);
  console.log(`PASS ${name}`);
}

console.log(`Citadel site story contract passed: ${checks.length}/${checks.length}`);
