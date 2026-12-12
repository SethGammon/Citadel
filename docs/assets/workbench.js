(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const input = get('cmd-input');
  const runtime = get('preview-agent');
  const prior = [];
  const command = () => runtime.value + ' ' + request();
  const box = document.querySelector('.saved-task');
  let index = -1;
  let saved;
  const plans = {
    'Inspect': ['Read the current state.', 'Report the first unresolved check.', 'Leave all changes local.'],
    'Review': ['Read the diff and relevant tests.', 'Link each finding to a file and line.', 'Separate blockers from suggestions.'],
    'Fix': ['Reproduce the failure or stop.', 'Keep existing assertions and make the smallest fix.', 'Rerun the related tests. Show the before and after.'],
    'Tests': ['Read the existing test suite.', 'Cover the missing behavior.', 'Run the focused tests and record the result.'],
    'Campaign': ['Record scope and a first milestone.', 'Verify the first phase and save decisions.', 'Inspect with /do operator before /do continue.'],
    'Fleet': ['Check which paths can change independently.', 'Use a separate worktree per agent.', 'Share discoveries. Recheck the combined diff.'],
    'Plan': ['Read the relevant files and state assumptions.', 'Define one verifiable milestone.', 'Stop at the first missing permission or input.']
  };
  const examples = {
    instant: 'status',
    skill: 'review README.md',
    campaign: 'plan this as a multi-session campaign',
    fleet: 'work on these scopes in parallel'
  };
  const request = () => input.value.trim().replace(/^(?:\/do|\$citadel\.do)(?:\s+|$)/i, '').trim();
  function choose(name) {
    get('plan-title').textContent = name + ' · suggested steps';
    get('task-name').textContent = request();
    const list = get('plan-steps');
    const steps = plans[name].map(step => step.replaceAll('/do', runtime.value));
    list.replaceChildren(...steps.map(step => {
      const item = document.createElement('li');
      item.textContent = step;
      return item;
    }));
    for (const option of get('choices').querySelectorAll('button')) option.setAttribute('aria-pressed', String(option.textContent === name));
    get('task-copy').textContent = [command(), ...steps].join('\n');
    get('task-copy').hidden = true;
    get('save-task').hidden = false;
    get('copy-state').textContent = '';
  }
  function fitInput() {
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  }
  function preview() {
    const prefix = input.value.trim().match(/^(\/do|\$citadel\.do)(?:\s+|$)/i);
    if (prefix) runtime.value = prefix[1].toLowerCase();
    input.value = request();
    fitInput();
    const text = request();
    if (!text) { clearPreview(); return; }
    if (prior[0] !== command()) prior.unshift(command());
    prior.length = Math.min(prior.length,20);
    index = -1;
    const r = route(text);
    const matches = r.candidates || [];
    const order = [
      [/\b(fleet|parallel|multiple agents|worktrees?)\b/i,'Fleet'],
      [/\b(campaign|migration|migrate|overhaul|rework|multi-session)\b/i,'Campaign'],
      [/\b(review|inspect|verify)\b/i,'Review'],
      [/\b(fix|broken|flaky|failing|debug)\b/i,'Fix'],
      [/\b(tests?|coverage)\b/i,'Tests']
    ];
    const suggested = order.find(([pattern]) => pattern.test(text))?.[1] || 'Plan';
    const exact = r.tier === 0;
    const info = get('route-info');
    info.textContent = exact ? (r.final ? 'Exact command · ' + r.tool : r.desc)
      : matches.length ? 'Keyword matches · ' + matches.join(' and ') + '. Choose an approach.'
      : 'No exact command. Pick an approach for the agent to confirm.';
    const modes = exact ? ['Inspect'] : [...new Set([suggested, 'Plan', 'Review', 'Campaign', 'Fleet'])];
    get('choices').replaceChildren(...modes.map(name => {
      const button = document.createElement('button');
      button.textContent = name;
      button.addEventListener('click', () => choose(name));
      return button;
    }));
    if (!exact) {
      const label = document.createElement('b');
      label.textContent = 'Intent';
      get('choices').prepend(label);
    }
    choose(modes[0]);
    get('save-task').hidden = exact;
    get('choices').hidden = exact;
    document.querySelector('.plan').hidden = exact;
    get('task-copy').textContent = exact ? command() : get('task-copy').textContent;
    get('copy-task').textContent = exact ? 'Copy request' : 'Copy plan';
    document.querySelector('.copy-line').hidden = false;
    get('task-copy').hidden = true;
  }
  function clearPreview() {
    fitInput();
    get('choices').hidden = true;
    document.querySelector('.plan').hidden = true;
    document.querySelector('.copy-line').hidden = true;
    get('task-copy').hidden = true;
    get('route-info').textContent = 'Press Enter or select an example to preview a plan.';
  }
  get('preview-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!request()) { clearPreview(); input.focus(); return; }
    preview();
  });
  runtime.addEventListener('change', () => {
    const chosen = get('choices').querySelector('[aria-pressed=true]')?.textContent;
    input.value = request();
    preview();
    if (chosen && !get('choices').hidden) choose(chosen);
  });
  window.addEventListener('resize', fitInput);
  input.addEventListener('input', () => { index = -1; clearPreview(); });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); input.form.requestSubmit(); return; }
    if (input.value.includes('\n') && !event.altKey) return;
    if (event.key === 'Escape') index = -1;
    else if (event.key === 'ArrowUp') index = Math.min(prior.length - 1, index + 1);
    else if (event.key === 'ArrowDown') index = Math.max(-1, index - 1);
    else return;
    event.preventDefault();
    input.value = prior[index] || '';
    clearPreview();
  });
  for (const b of document.querySelectorAll('[data-pool]')) b.addEventListener('click', () => {
    input.value = examples[b.dataset.pool];
    preview();
  });
  get('save-task').onclick = () => {
    const mode = get('choices').querySelector('[aria-pressed=true]').textContent;
    saved = {request:request(), mode, prefix:runtime.value};
    box.hidden = false;
    get('handoff-status').textContent = command() + '\nNext · ' + get('plan-steps').firstElementChild.textContent + '\nSaved in this tab until refresh. No files changed.';
    input.value = '';
    get('task-name').textContent = '';
    get('plan-steps').replaceChildren();
    get('task-copy').textContent = '';
    clearPreview();
    get('route-info').textContent = 'Session closed. Try another request or restore the saved plan.';
    get('new-task').focus();
  };
  get('new-task').onclick = () => {
    if (!saved) return;
    runtime.value = saved.prefix;
    input.value = saved.request;
    preview();
    choose(saved.mode);
    get('plan-title').textContent = 'Simulated fresh session · ' + saved.mode + ' plan restored';
    box.hidden = true;
    saved = null;
    get('copy-task').focus();
  };
  async function copy(text, notice, element) {
    try {
      await navigator.clipboard.writeText(text);
      notice.textContent = 'Copied';
    } catch {
      element.hidden = false;
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      notice.textContent = 'Copy the selected text manually.';
    }
  }
  get('copy-task').onclick = () => copy(get('task-copy').textContent, get('copy-state'), get('task-copy'));
  preview();

  const waves = [
    ['Type found','Waiting','Waiting','The API permits null prices.','The other worktrees still assume a number. Share the type before either branch changes the UI.',
      '  // shared/price.ts\n− type Price = number\n+ type Price = number | null','Relay discovery →'],
    ['Shared','Guard added','Fallback added','Two branches handled null differently.','The component shows N/A for a missing price. Utilities converts it to zero. Compare their edits before landing the last change.',
      '  // shared/format.ts\n  Components  null → "N/A"\n  Utilities   null → "$0"','Inspect conflict →'],
    ['Merged','Merged','Blocked','Keep the missing price distinct.','Two worktrees merged. The last one stops at line 8 of shared/format.ts. Accepting the fallback would display an unknown price as free.',
      '  // shared/format.ts:8\n  if (price == null) return "N/A"\n− return format(price ?? 0)\n+ return format(price)','Keep the null guard →'],
    ['Merged','Merged','Reconciled','The final branch can be checked.','The utility now preserves the guard. Run the combined tests before merging. This example ends with a proposed patch.',
      '  // shared/format.test.ts\n  expect(render(null)).toBe("N/A")\n  expect(render(0)).toBe("$0")','Try again ↺']
  ];
  let wave = 0;
  function drawWave(n) {
    wave = n;
    const data = waves[n];
    document.querySelector('.branches').dataset.wave = n;
    document.querySelectorAll('.worktrees strong').forEach((strong,i) => { strong.textContent = data[i]; });
    ['conflict-title','conflict-desc','conflict-code','share'].forEach((id,i) => { get(id).textContent = data[i+3]; });
  }
  get('share').onclick = () => drawWave((wave + 1) % waves.length);
  get('fleet-reset').onclick = () => drawWave(0);

  const demo = get('inspect-demo');
  document.querySelector('[data-copy="inspect-demo"]').onclick = () => copy(demo.textContent, get('pr-status'), demo);
  get('inspect-toggle').onclick = event => {
    const show = event.currentTarget.getAttribute('aria-expanded') !== 'true';
    event.currentTarget.setAttribute('aria-expanded', String(show));
    document.querySelector('.pr-pane').classList.toggle('revealed',show);
    document.querySelectorAll('[data-after]').forEach(cell => { cell.textContent = show ? cell.dataset.after : '?'; });
    get('pr-outcome').textContent = show ? 'Checkout journey was skipped. Verify it on the merge commit before relying on the result.' : 'The pull request and merge have different commit IDs.';
    event.currentTarget.textContent = show ? 'Reset example' : 'Inspect the merge →';
  };
  let landed = 0;
  let running;
  const queue = get('queue');
  for (let i=1;i<=15;i++) {
    const tag = document.createElement('span');
    tag.textContent = String(i).padStart(2,'0');
    queue.append(tag);
  }
  function stopQueue() {
    clearTimeout(running);
    running = 0;
    get('land').textContent = landed === 15 ? 'Replay queue' : 'Continue';
  }
  function land() {
    if (landed === 15) landed = 0;
    landed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 15 : landed + 1;
    Array.from(queue.children).forEach((tag,i) => {
      tag.classList.toggle('done', i < landed);
      tag.classList.toggle('pending', i === landed);
    });
    get('landed').textContent = landed + ' of 15 merged';
    if (landed === 15) { stopQueue(); return; }
    get('land').textContent = 'Pause';
    running = setTimeout(land,360);
  }
  get('land').onclick = () => running ? stopQueue() : land();
  get('deploy').addEventListener('toggle', () => { if (!get('deploy').open && running) stopQueue(); });
  get('evidence-toggle').onclick = event => {
    const missing = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed',String(missing));
    event.currentTarget.textContent = missing ? 'Restore record' : 'Remove record';
    get('codex-proof').textContent = missing ? 'Unknown · missing record' : '2 / 2 verified';
    get('verdict-proof').textContent = missing ? 'Insufficient evidence. Only one branch has a result.' : 'Verified tie. Both branches passed.';
  };
  function openLinkedPanel() {
    for (const panel of document.querySelectorAll('details[id]')) {
      if ('#' + panel.id === location.hash) panel.open = true;
    }
  }
  openLinkedPanel();
  window.addEventListener('hashchange', openLinkedPanel);
  const guide = get('skill-guide');
  document.querySelector('[href="#skill-guide"]').addEventListener('click', () => {
    guide.querySelector('details').open = true;
  });
  const search = document.getElementById('skill-search');
  const skills = [...guide.querySelectorAll('.catalog li')];
  const descriptions = new Map(TIER2.map(item => [item.skill, item.desc]));
  skills.forEach(item => {
    const description = descriptions.get(item.textContent);
    if (description) item.querySelector('a').title = description;
  });
  search.addEventListener('input', () => {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const item of skills) {
      const description = descriptions.get(item.textContent) || '';
      item.hidden = !(item.textContent + ' ' + description).toLowerCase().includes(query);
      if (!item.hidden) count++;
    }
    document.getElementById('skill-count').textContent = query ? count + (count === 1 ? ' match' : ' matches') : '';
  });
})();


// Install commands stay local. On denial, select exactly the text the visitor can see.
(() => {
  const setup = document.getElementById('install-section');
  const tabs = [...setup.querySelectorAll('[data-runtime]')];
  function selectRuntime(tab) {
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectRuntime(tab));
    tab.addEventListener('keydown', event => {
      const offsets = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      const target = tabs[(offsets[event.key] + tabs.length) % tabs.length];
      selectRuntime(target);
      target.focus();
    });
  });

  setup.querySelectorAll('.setup-step').forEach(step => {
    const notice = step.querySelector('.setup-feedback');
    if (!notice) return;
    let timer;
    let lastClick = 0;
    const buttons = [...step.querySelectorAll('[data-copy]')];
    function reset() {
      clearTimeout(timer);
      buttons.forEach(button => {
        button.classList.remove('is-copied');
        button.textContent = 'Copy';
      });
      notice.textContent = notice.dataset.hint;
      delete notice.dataset.error;
    }
    buttons.forEach(button => {
      const target = document.getElementById(button.dataset.copy);
      // Keep option names intact when a command wraps at a narrow width.
      target.replaceChildren(...target.textContent.split(/(--[a-z-]+|citadel@citadel-local)/).map(part => {
        if (!part.startsWith('--') && part !== 'citadel@citadel-local') return part;
        const flag = document.createElement('span');
        flag.textContent = part;
        return flag;
      }));
      button.addEventListener('click', async () => {
        reset();
        const click = ++lastClick;
        try {
          await navigator.clipboard.writeText(target.textContent.trim());
          if (click !== lastClick) return;
          button.classList.add('is-copied');
          button.textContent = 'Copied';
          notice.textContent = target.id.startsWith('first-request') ? 'Request copied.' : 'Command copied.';
          timer = setTimeout(reset, 3000);
        } catch {
          if (click !== lastClick || !target.getClientRects().length) return;
          const range = document.createRange();
          range.selectNodeContents(target);
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          notice.dataset.error = '';
          notice.textContent = target.id.startsWith('first-request')
            ? 'Copy the selected request manually.'
            : 'Copy the selected command manually.';
        }
      });
    });
  });
})();
