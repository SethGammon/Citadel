#!/usr/bin/env node
'use strict';

// Browser checks for the interactions that a static release manifest cannot cover.
// Requires Playwright with Chromium. The default target is an ephemeral loopback server.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { createStaticServer } = require('./capture-application-media');

async function verifyRecovery(page) {
  const machine = page.locator('.machine');
  const action = page.locator('#op-action');
  const state = () => machine.getAttribute('data-phase');
  const height = (await machine.boundingBox()).height;
  const timing = await page.evaluate(() => new Promise(resolve => {
    const start = performance.now();
    document.querySelector('[data-run]').click();
    const phase = document.querySelector('.machine').dataset.phase;
    requestAnimationFrame(() => resolve({ phase, firstFrameMs: Math.round(performance.now() - start) }));
  }));
  assert.equal(timing.phase, '1', 'Run must advance synchronously');
  await page.locator('.machine[data-phase="4"][data-active="false"]').waitFor({ timeout: 7000 });
  assert.equal(await action.innerText(), 'Kill session');
  const handoff = page.locator('#artifact-text');
  const saved = await handoff.innerText();
  const box = await handoff.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height, 'Handoff below viewport');
  await action.click();
  assert.equal(await state(), '5');
  assert.equal(await handoff.innerText(), saved);
  assert.match(await page.locator('#artifact-type').innerText(), /pending/);
  await action.press('Enter');
  assert.equal(await state(), '6');
  assert.equal(await handoff.innerText(), saved);
  assert.equal(await page.locator('#blind').innerText(), '2 posts');
  assert.equal(await page.locator('#protected').innerText(), '1 post');
  await page.locator('#op-back').click();
  await page.locator('#retry-blind').click();
  assert.equal(await page.locator('#scene-name').innerText(), 'Posted twice');
  await action.click();
  await action.click();
  assert.equal(await machine.getAttribute('data-active'), 'false', 'Pause');
  await page.locator('#op-forward').click();
  assert.equal(await state(), '2');
  const sizes = await machine.evaluate(element => Array.from(element.querySelectorAll('[data-frame]'), button => {
    button.click();
    return element.getBoundingClientRect().height;
  }));
  assert.equal(sizes.length, 7);
  assert.ok(sizes.every(size => Math.abs(size - height) < 1), 'Stage height drift ' + sizes);
  await page.locator('#inspect-current').click();
  const cases = await page.evaluate(() => window.CitadelTrace.cases);
  assert.equal(cases.length, 6);
  for (const [index, row] of cases.entries()) {
    await page.selectOption('#cut-at', { index });
    for (const when of ['before', 'after']) {
      await page.locator('[data-snapshot="' + when + '"]').click();
      assert.deepEqual(JSON.parse(await page.locator('#snapshot').innerText()), row.citadel[when]);
    }
    const outcome = await page.locator('#op-id').textContent();
    assert.ok(outcome.includes(row.citadel.after.at(-1).state), outcome);
    assert.equal(parseInt(await page.locator('#protected').textContent(), 10), row.citadel.attemptsAfter);
    assert.equal(parseInt(await page.locator('#blind').textContent(), 10), row.blind.attemptsAfter);
  }
  await page.locator('#op-reset').click();
  assert.equal(await state(), '0');
  assert.equal(await page.locator('#cut-at').evaluate(el => el.selectedIndex), 3);
  return { height, firstFrameMs: timing.firstFrameMs };
}

async function verifyPlayground(page) {
  const editor = page.locator('#cmd-input');
  const ask = async text => { await editor.fill(text); await editor.press('Enter'); };
  const copied = () => page.evaluate(() => window.copied);
  await ask('$citadel.do status');
  await page.click('#copy-task');
  assert.equal(await copied(), '$citadel.do status');
  await page.click('[data-pool="campaign"]');
  await page.click('#copy-task');
  const plan = await copied();
  assert.ok(plan.startsWith('$citadel.do ') && plan.includes('$citadel.do operator') && !plan.includes('/do'));
  await page.click('#save-task');
  assert.equal(await editor.inputValue(), '');
  assert.equal(await page.locator('#plan-steps li').count(), 0);
  await ask('/do Review the type change');
  await page.click('#copy-task');
  assert.match(await copied(), /^\/do Review the type change/);
  await page.click('#new-task');
  await page.click('#copy-task');
  assert.equal(await copied(), plan);
  await page.selectOption('#preview-agent', '/do');
  await page.click('#copy-task');
  assert.match(await copied(), /^\/do /);
  for (const wave of ['1', '2', '3', '0']) {
    await page.click('#share');
    assert.equal(await page.locator('.branches').getAttribute('data-wave'), wave);
    if (wave === '2') assert.match(await page.locator('.worktrees').innerText(), /Blocked/);
  }
  await page.click('#inspect-toggle');
  assert.deepEqual(await page.locator('[data-after]').allTextContents(), ['✓ Passed', 'Skipped']);
  await page.click('#deploy summary');
  await page.click('#land');
  await page.getByText('15 of 15 merged', { exact: true }).waitFor({ timeout: 8000 });
  await page.click('#operation-fork summary');
  await page.click('#evidence-toggle');
  assert.match(await page.locator('#verdict-proof').innerText(), /Insufficient/);
  await page.click('#evidence-toggle');
  assert.match(await page.locator('#verdict-proof').innerText(), /Verified/);
  for (const agent of ['claude', 'codex']) {
    await page.click('#runtime-tab-' + agent);
    const buttons = await page.locator('#runtime-panel-' + agent + ' [data-copy]').all();
    assert.equal(buttons.length, 3);
    for (const button of buttons) {
      const id = await button.getAttribute('data-copy');
      const goal = (await page.locator('#' + id).textContent()).trim();
      assert.equal(await button.innerText(), 'Copy');
      assert.ok(['none', 'normal', '""'].includes(await button.evaluate(b => getComputedStyle(b, '::after').content)));
      await button.click();
      assert.equal(await copied(), goal);
      assert.equal(await button.innerText(), 'Copied');
    }
  }
  await page.evaluate(() => { window.deny = true; });
  await page.click('[data-copy="first-request-codex"]');
  assert.equal(await page.evaluate(() => String(window.getSelection())), await page.locator('#first-request-codex').textContent());
  await page.click('[href="#skill-guide"]');
  await page.fill('#skill-search', '/fleet');
  assert.ok(await page.locator('.catalog li:visible').count() > 0);
}

async function main() {
  const server = process.argv.includes('--hosted') ? null : createStaticServer();
  if (server) await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = server ? 'http://127.0.0.1:' + server.address().port + '/Citadel/' : 'https://sethgammon.github.io/Citadel/';
  let browser;
  try {
    browser = await chromium.launch();
    for (const [width, height] of [[1440, 900], [1280, 720], [768, 1024], [390, 844], [320, 650]]) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: width === 1440 ? 'no-preference' : 'reduce' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.setDefaultTimeout(6000);
      // Never touch a user's clipboard.
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: {
          async writeText(text) { if (window.deny) throw new Error('Denied'); window.copied = text; }
        } });
      });
      await page.goto(base, { waitUntil: 'load', timeout: 30000 });
      await page.evaluate(() => document.fonts.ready);
      const results = await verifyRecovery(page);
      if (width === 1440 || width === 390) await verifyPlayground(page);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      console.log(width, results, 'PASS');
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
