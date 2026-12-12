// The cart is a worked example. Only the recovery decisions come from the runner.
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const machine = document.querySelector('.machine');
  const action = get('op-action');
  const trace = window.CitadelTrace;
  const selector = get('cut-at');
  const stops = Array.from(machine.querySelectorAll('[data-frame]'));
  const frames = [
    ['A failing test', 'Empty carts crash at checkout. Trace the failure across three branches.',
      'cart.test.ts', 'Test', 'expect(total([])).toBe(0)\n\nReceived  TypeError\nExpected  0'],
    ['Empty cart crashes', 'The sum has no starting value.',
      'tests / cart.test.ts', '1 failed', 'FAIL  empty cart\n\nTypeError: Reduce of empty array\n  at total (cart.ts:12)'],
    ['One-line fix', 'Start the sum at zero.',
      'patch / cart.ts', 'Diff', '  function total(prices) {\n−   return prices.reduce(add)\n+   return prices.reduce(add, 0)\n  }'],
    ['All eight tests pass', 'Assertions intact. Save the handoff.',
      'review / cart.test.ts', '8 passed', '✓ empty cart returns zero\n✓ 7 existing tests\n\nOriginal assertions unchanged'],
    ['Release note sent', 'The confirmation hasn’t reached disk. Kill the session now to see what survives.'],
    ['The chat is gone', 'The handoff survives. Check the journal or risk posting twice?'],
    ['The new session reads the journal', '']
  ];
  const handoff = 'Fix     Empty cart now totals 0\nTests   8 passed\nRisk    A second post duplicates the note';
  const saved = ['handoff.md', 'Saved', handoff];
  const current = () => trace.cases[selector.selectedIndex];
  const digest = entry => entry ? entry.entry_hash.slice(7, 19) : 'no entry';
  const stages = ['Before journal write', 'Pending saved', 'Ready to post', 'Release note sent', 'Confirmation pending', 'Confirmation saved'];
  const instructions = [
    'No journal entry yet. Kill the session before the agent marks its intent.',
    'Intent is on disk. Kill the session before the agent makes the post.',
    'The post is about to run. Kill the session while the journal still says pending.',
    'The confirmation hasn’t reached disk. Kill the session now to see what survives.',
    'The post went through. Kill the session just before the confirmation is saved.',
    'The journal has the receipt. Kill the session and see whether the agent repeats the post.'
  ];
  let step = 0;
  let blindRetry = false;
  let lastText;
  let timer = 0;
  let snapshot = 'before';
  function inspect() {
    const row = current();
    const entry = row.citadel;
    const records = entry[snapshot];
    get('snapshot').textContent = JSON.stringify(records, null, 2);
    for (const b of document.querySelectorAll('[data-snapshot]')) {
      b.setAttribute('aria-pressed', String(b.dataset.snapshot === snapshot));
    }
    const intact = entry.before.every((item, i) => JSON.stringify(item) === JSON.stringify(entry.after[i]));
    get('hash-match').textContent = entry.before.length
      ? (intact ? 'All prior entries match byte for byte.' : 'Prior entries differ.')
      : 'No entries had been written when the session was interrupted.';
    get('cut-result').textContent = 'Posts before the interruption · ' + entry.attemptsBefore +
      '. After restart · ' + row.blind.attemptsAfter + ' with blind retry, ' + entry.attemptsAfter +
      ' with Citadel. Citadel ' + entry.recovery_execution + ' the one-time action. The repeatable action ' +
      row.safe.recovery_status + '.';
  }
  function render() {
    const row = current();
    const entry = row.citadel;
    const checkpoint = (step === 6 ? entry.after : entry.before).at(-1);
    const policy = entry.recovery_execution;
    const blocked = policy === 'blocked';
    const scene = frames[step];
    const live = Boolean(timer);
    machine.dataset.phase = step;
    machine.dataset.active = String(live);
    action.dataset.intent = step === 4 ? 'cut' : step === 5 ? 'recover' : '';
    action.textContent = live ? 'Pause' : ['Run example', 'Continue', 'Continue', 'Continue', 'Kill session', 'Check journal', 'Replay'][step];
    get('op-back').setAttribute('aria-disabled', String(step === 0));
    get('op-forward').setAttribute('aria-disabled', String(step === 6));
    const note = step === 6 && blindRetry
      ? (row.blind.attemptsAfter > 1 ? "The new session repeated the post. The journal would have prevented the second copy." : "The first session never posted. This retry worked, but the new session had no proof it was safe.")
      : step === 6 ? (blocked
      ? 'Pending could mean already posted. Citadel stops for confirmation instead of risking a duplicate.'
      : policy === 'skipped' ? 'The saved receipt proves the post completed. Citadel skips it.' : 'No intent was written and no post was attempted. Citadel can run the step once.')
      : step === 4 ? instructions[selector.selectedIndex] : scene[1];
    get('scene-name').textContent = step === 4 ? stages[selector.selectedIndex] : step === 6
      ? (blindRetry ? (row.blind.attemptsAfter > 1 ? 'Posted twice' : 'Posted once') : blocked ? 'Check before repeating' : policy === 'skipped' ? 'Receipt found' : 'Safe to begin') : scene[0];
    get('scene-desc').textContent = note;
    get('verdict').hidden = step !== 6;
    get('blind').textContent = row.blind.attemptsAfter + (row.blind.attemptsAfter === 1 ? ' post' : ' posts');
    get('blind-note').textContent = row.blind.attemptsAfter > 1 ? 'Duplicated' : 'Re-ran once';
    get('protected').textContent = entry.attemptsAfter + (entry.attemptsAfter === 1 ? ' post' : ' posts');
    get('protected-note').textContent = blocked ? 'Paused for review' : policy === 'skipped' ? 'Skipped repeat' : 'Executed once';
    const [file, state, text] = step < 4 ? scene.slice(2) : saved;
    get('artifact-path').textContent = file;
    get('artifact-type').textContent = step >= 4 ? 'Journal · ' + (checkpoint?.state || 'empty') : state;
    if (text !== lastText) {
      get('artifact-text').replaceChildren(...text.split('\n').map(line => {
        const span = document.createElement('span');
        span.textContent = line || ' ';
        if (/^[✓+]/.test(line)) span.className = 'plus';
        if (/^(FAIL|−|Received)/.test(line)) span.className = 'minus';
        return span;
      }));
      lastText = text;
    }
    get('op-id').textContent = step >= 4
      ? (step === 6 ? 'New session' : step === 5 ? 'Offline' : 'On disk') + ' · ' +
        (checkpoint?.state || 'empty') + (checkpoint ? ' / ' + digest(checkpoint) : '')
      : 'cart / empty-total';
    stops.forEach((b, i) => {
      b.setAttribute('aria-current', i === step ? 'step' : 'false');
      b.classList.toggle('past', i < step);
    });
    get('retry-blind').hidden = step !== 5;
    get('inspect-current').hidden = step < 4;
    get('inspect-current').textContent = step === 6 ? 'Inspect recovered journal ↓' : step === 5 ? 'View journal ↓' : 'Inspect saved journal ↓';
    // Keep the diagram and all controls mounted while the event advances.
    machine.querySelectorAll('.worker').forEach((node, i) => {
      node.classList.toggle('on', step > i && step < 5);
      node.classList.toggle('now', step === i + 1);
    });
  }
  function move(to, play = false, blind = false) {
    blindRetry = blind;
    clearTimeout(timer);
    timer = 0;
    step = Math.max(0, Math.min(6, to));
    if (play && step < 4) {
      timer = setTimeout(() => move(step + 1, true), [0, 1450, 1650, 1550][step]);
    }
    render();
  }
  get('retry-blind').addEventListener('click', () => {
    move(6, false, true);
    action.focus({preventScroll:true});
  });
  action.addEventListener('click', () => {
    if (timer) return move(step);
    if (step >= 4 && step < 6) return move(step + 1);
    move(step === 6 ? 1 : step + 1, true);
  });
  get('op-back').removeAttribute('disabled');
  get('op-back').addEventListener('click', () => { if (step > 0) move(step - 1); });
  get('op-forward').addEventListener('click', () => { if (step < 6) move(step + 1); });
  get('op-reset').addEventListener('click', () => {
    selector.selectedIndex = 3;
    snapshot = 'before';
    inspect();
    move(0);
  });
  stops.forEach((b,i) => b.addEventListener('click', () => move(i)));
  document.querySelectorAll('a[href="#product-story"]').forEach(a => a.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    selector.selectedIndex = 3;
    snapshot = 'before';
    inspect();
    if (!a.hasAttribute('data-run')) return move(0);
    event.preventDefault();
    if (location.hash !== a.hash) history.pushState(null, '', a.hash);
    get('product-story').scrollIntoView({behavior:'instant'});
    action.focus({preventScroll:true});
    move(1, true);
  }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) move(step); });
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
    if (timer && !entry.isIntersecting) move(step);
  }).observe(machine);
  selector.addEventListener('change', () => {
    snapshot = 'before';
    inspect();
    move(6);
  });
  get('inspect-current').addEventListener('click', () => {
    get('journal').open = true;
    snapshot = step === 6 ? 'after' : 'before';
    inspect();
    get('journal').scrollIntoView({block:'nearest'});
    selector.focus({preventScroll:true});
  });
  document.querySelectorAll('[data-snapshot]').forEach(b => b.addEventListener('click', () => {
    snapshot = b.dataset.snapshot;
    inspect();
  }));
  inspect();
  render();
})();
