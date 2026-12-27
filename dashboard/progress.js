/* Local development evidence and checkpoint review. The dashboard never
   invokes a provider, submits a command or constructs executable markup. */
'use strict';

window.CitadelDevelopment = (() => {
  const node = (tag, cls, value) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = String(value);
    return el;
  };
  const div = (cls, ...kids) => {
    const el = node('div', cls);
    el.append(...kids.filter(Boolean));
    return el;
  };
  const text = (s, cls = 'dp-note') => node('p', cls, s);
  const label = s => node('span', 'dp-label', s);
  const title = s => node('h2', 'dp-title', s);
  const heading = s => node('h3', 'dp-heading', s);
  const mono = s => node('span', 'dp-mono', s);
  const line = (...kids) => div('dp-line', ...kids);
  const card = (...kids) => div('dp-card', ...kids);
  const tag = (s, tone = '') => node('span', 'dp-tag ' + tone, s);
  const tone = v => ['ready', 'retained', 'complete', 'passed'].includes(v) ? 'dp-good'
    : ['stop', 'rollback', 'changed', 'failed', 'reconcile'].includes(v) ? 'dp-bad'
      : ['unchecked', 'unknown', 'selection changed', 'partial', 'review', 'hold', 'signed-out'].includes(v) ? 'dp-warn' : '';
  const provider = { codex: 'Codex', claude: 'Claude', github: 'GitHub' };
  const when = v => v ? new Date(v).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }) : 'Unchecked';
  const usd = n => n == null ? 'Unknown' : '$' + (n / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  function duration(n) {
    if (n == null) return 'Unknown';
    const sec = Math.round(n);
    if (sec < 60) return sec + 's';
    if (sec > 3599) return Math.floor(sec / 3600) + 'h ' + Math.floor(sec % 3600 / 60) + 'm';
    return Math.floor(sec / 60) + 'm ' + sec % 60 + 's';
  }
  function link(title, href) {
    const a = node('a', 'dp-link', title);
    a.href = href;
    if (href.startsWith('https://github.com/')) { a.rel = 'noreferrer noopener'; a.target = '_blank'; }
    return a;
  }
  function button(name, onClick, style = '') {
    const b = node('button', 'dp-btn ' + style, name);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }
  function command(cmd, demo) {
    const code = node('code', 'dp-code', cmd);
    if (demo) return div('dp-command', code);
    const copy = button('Copy', async () => {
      try {
        await navigator.clipboard.writeText(cmd);
        copy.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = 'Selected';
      }
      setTimeout(() => { copy.textContent = 'Copy'; }, 2400);
    });
    copy.setAttribute('aria-live', 'polite');
    return div('dp-command', code, copy);
  }
  function details(name, ...kids) {
    const group = node('details', 'dp-details');
    group.append(node('summary', '', name), ...kids);
    return group;
  }
  function choose(label, entries, apply, initial) {
    const group = div('dp-switch');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    for (const [k, name] of entries) {
      const b = button(name, () => {
        for (const child of group.children) child.setAttribute('aria-pressed', String(child === b));
        apply(k);
      });
      b.setAttribute('aria-pressed', String(initial === k));
      group.append(b);
    }
    return group;
  }

  function shell(panel, demo, refresh) {
    const actions = div('dp-actions', demo ? null : button('Refresh', refresh),
      link(demo ? 'Back to local' : 'Explore sample', '#/' + panel + (demo ? '' : '/demo')));
    return div('dp-shell', line(
      demo ? div('dp-actions', tag('Sample', 'dp-warn'), text('Simulated data · No changes saved'))
        : div('dp-actions', tag('Local'), text('Read-only snapshot · Refresh after terminal changes')), actions));
  }
  function stat(name, value, foot) {
    return div('dp-stat', label(name), node('strong', 'dp-value', value), text(foot));
  }
  function outcomes(data) {
    const stats = div('dp-stats');
    function show(days) {
      const w = data.windows.find(w => w.days === days);
      stats.replaceChildren(
        stat('Accepted', w.attempts ? w.accepted + ' / ' + w.attempts : '—', 'Owner accepted and matched'),
        stat('Attention', duration(w.seconds_per_accepted), 'Active time per accepted result'),
        stat('Cost', usd(w.micros_per_accepted), w.cost_coverage + ' of ' + w.attempts + ' runs priced'),
        stat('Corrections', w.attempts ? w.corrections : '—', w.retries + ' retries · ' + w.incidents + ' incidents'));
    }
    show(7);
    return div('dp-stack', line(heading('Measured outcomes'), choose('Time window',
      [[1, '24h'], [7, '7 days'], [30, '30 days']], show, 7)), stats,
    text('All recorded trial arms. Citadel checks artifacts or signed receipts. The operator reports acceptance, time and spend.'));
  }

  function comparison(t, demo) {
    const arms = ['baseline', 'candidate', ...(t.followup ? ['followup'] : [])];
    const grid = div('dp-gridtable' + (t.followup ? ' dp-four' : ''));
    grid.append(label('Measure'), ...arms.map(a => label(a === 'followup' ? 'Later jobs' : a)));
    const metrics = [
      ['Accepted', a => a.accepted + ' / ' + a.recorded],
      ['Time per accepted', a => duration(a.seconds_per_accepted)],
      ['Cost per accepted', a => usd(a.micros_per_accepted)],
      ['Corrections', a => a.corrections], ['Retries', a => a.retries],
      ['Recovered', a => a.recovery_coverage ? a.recovered + ' / ' + a.recovery_coverage : 'Unknown'],
      ['Incidents', a => a.incidents],
    ];
    for (const [name, value] of metrics) grid.append(node('span', '', name), ...arms.map(k => mono(value(t[k]))));
    const cases = t.evidence.map(r => line(mono(r.case + ' / ' + r.arm),
      tag(r.incident !== 'none' ? r.incident : r.accepted ? 'Accepted' : r.outcome === 'accepted' ? 'Mismatch' : r.outcome,
        r.accepted ? 'dp-good' : 'dp-bad')));
    let improvement;
    if (t.change) {
      const { value, unit, measure } = t.change;
      const amount = (value > 0 ? '+' : '') + value + (unit === '%' ? '%' : ' pp');
      improvement = div('dp-figure', node('strong', 'dp-value', amount),
        text(measure + ' vs baseline' + (t.followup ? ' · later jobs' : '')));
    }
    return card(line(heading(t.id), tag(t.verdict, tone(t.verdict))), improvement, text(t.reason), grid,
      text('Primary measure · ' + t.metric + '   /   ' + (t.verifier === 'signed-receipt' ? 'Signed receipts' : 'Artifact matches') +
        (t.next ? '   /   Next · ' + t.next.case + ' on ' + t.next.arm : '')),
      t.next?.run_id ? mono(t.next.run_id) : null,
      cases.length ? details('Inspect ' + cases.length + ' records', ...cases) : null,
      command('citadel progress brief ' + t.id, demo));
  }

  function ciCard(scan, demo, history) {
    const ci = scan?.ci;
    const box = card(line(heading('Citadel tests'), tag(ci?.status ?? 'No scan', tone(ci?.status))));
    if (!ci?.count) {
      box.append(text(ci?.reason ? 'Results unavailable · ' + ci.reason : 'Read up to 20 public main-branch test runs on demand.'),
        command('citadel progress scan', demo));
    } else {
      const groups = [['first', 'First pass', 'dp-first'], ['retried', 'After retry', 'dp-retry'],
        ['failed', 'Failed', 'dp-failed'], ['unknown', 'Other', 'dp-unknown']];
      const bar = div('dp-runbar');
      bar.setAttribute('aria-hidden', 'true');
      const counts = div('dp-counts');
      for (const [key, name, cls] of groups) {
        for (let i = 0; i < ci[key]; i++) bar.append(div(cls));
        counts.append(div('dp-legend', div('dp-swatch ' + cls), mono(ci[key]), text(name)));
      }
      box.append(div('dp-figure', node('strong', 'dp-value', Math.round(ci.first * 100 / ci.count) + '%'),
        text('first pass across ' + ci.count + ' runs')), bar, counts, text('Checked ' + when(scan.captured_at)));
      if (ci.cases.length) {
        const exceptions = ci.cases.map(c => div('dp-run', line(c.url ? link('Run ' + c.id + ' ↗', c.url) : mono('Run ' + c.id),
          mono(c.attempts + ' attempts')), text(c.initial + ' · final ' + c.result)));
        box.append(details('Inspect ' + exceptions.length + ' exceptions', ...exceptions));
      }
      if (history.length > 1) {
        box.append(details('Daily snapshots', text('Windows may overlap. Each line represents one scan.'),
          ...history.slice(-14).reverse().map(p => line(text(when(p.at)), mono(p.first + '/' + p.count + ' first pass')))));
      }
    }
    return box;
  }
  function decisions(d) {
    const coverage = d.coverage;
    const foot = details('How to read these counts', ...d.limitations.map(s => text(s)));
    const rows = Object.entries(d.categories).filter(([, count]) => count > 0);
    return card(line(heading('Approval friction'), tag('24 hours')),
      div('dp-figure', node('strong', 'dp-value', d.blocked ?? 'Unknown'), text('blocked events')),
      ...rows.map(([category, count]) => line(text(category.replaceAll('_', ' ')), mono(count))),
      line(text('Edit coverage'), tag(coverage.status, coverage.status === 'observed' ? '' : 'dp-warn')),
      text((coverage.edit_events ?? 'Unknown') + ' edits · ' + (coverage.post_edit_events ?? 'unknown') + ' post-edit timings'),
      ['legacy', 'mixed'].includes(coverage.local_codex) ? text('Local Codex edit matchers need review.') : null,
      foot);
  }

  function ideas(r) {
    const out = div('dp-stack');
    if (!r.ideas.length) out.append(card(heading('Build a test from evidence'),
      text('Run a public scan or start a comparison from a local problem.'), command('citadel progress --help', r.demo)));
    for (const i of r.ideas) {
      const src = r.scan?.upstream.find(u => u.id === i.focus);
      const links = div('dp-actions');
      if (src && !r.demo) {
        if (src.compare_url) links.append(link('Compare revisions ↗', src.compare_url));
        links.append(link('Read reference ↗', i.source.url));
      }
      const proof = details('Test plan', text(i.test), text('Measure ' + i.metric + ' with comparable, held-out outputs.'),
        command('citadel progress brief ' + i.focus, r.demo));
      out.append(card(line(heading(i.title), tag(src ? src.status : 'Local', src?.status === 'changed' ? 'dp-warn' : '')),
        text(i.why), src ? line(mono(src.repo + ' · ' + src.license + ' · ' + src.sha.slice(0, 8)), links) : null, proof));
    }
    for (const u of r.scan?.upstream || []) {
      if (u.status === 'unknown') out.append(card(line(heading(u.interest), tag('Unknown', 'dp-warn')), text(u.repo + ' · ' + u.reason)));
    }
    return out;
  }

  function progress(data, refresh) {
    const root = shell('progress', data.demo, refresh);
    const area = div('dp-stack');
    const next = data.next;
    const active = data.trials.find(t => next.command === 'citadel progress brief ' + t.id);
    const hero = div('dp-focus', div('dp-stack', label('Next review'), title(next.title), text(next.reason)), command(next.command, data.demo));
    function show(key) {
      area.replaceChildren();
      if (key === 'ideas') return area.append(ideas(data));
      if (key === 'trials') {
        if (!data.trials.length) area.append(card(heading('Run a comparison'), text('Choose one measurable change and freeze the expected outputs before testing both versions.'),
          command('citadel progress --help', data.demo)));
        for (const trial of data.trials) area.append(comparison(trial, data.demo));
        return;
      }
      const left = div('dp-stack', active ? comparison(active, data.demo) : null, decisions(data.decisions));
      const right = div('dp-stack', ciCard(data.scan, data.demo, data.history));
      if (data.scan) {
        const changes = data.scan.upstream.filter(u => u.status === 'changed').length;
        right.append(card(line(heading('Upstream references'), tag(data.scan.status, tone(data.scan.status))),
          text(changes + ' changed · ' + data.scan.upstream.filter(u => u.status === 'unknown').length + ' unknown'),
          command('citadel progress scan', data.demo)));
      }
      area.append(outcomes(data), div('dp-columns', left, right));
    }
    const sections = [['review', 'Overview'], ['ideas', 'Test ideas · ' + data.ideas.length], ['trials', 'Trials · ' + data.trials.length]];
    root.append(hero, choose('Progress sections', sections, show, 'review'), area);
    show('review');
    return root;
  }

  function profile(p, demo) {
    const box = card(line(label(provider[p.provider]), tag(p.status, tone(p.status))),
      title(p.alias), text(p.selected ? 'Selected for this checkout' : p.status === 'ready' ? 'Available profile' : 'Unselected profile'));
    if (p.limits) {
      const meter = node('meter', 'dp-quota');
      meter.min = 0;
      meter.max = 100;
      meter.value = p.limits.used_percent;
      meter.setAttribute('aria-label', 'Reported primary quota used');
      box.append(meter, line(mono(p.limits.used_percent + '% used'), text(p.limits.resets_at ? 'Resets ' + when(p.limits.resets_at) : 'Reset unknown')));
    } else box.append(text(p.provider === 'github' ? 'Separate publishing identity' : 'Quota unknown'));
    const cmd = p.selected || p.status !== 'ready' ? 'citadel accounts status ' : 'citadel accounts select ';
    box.append(text(p.at ? 'Last checked ' + when(p.at) : 'Check from the terminal'),
      details(p.selected || p.status !== 'ready' ? 'Check sign-in' : 'Select in terminal',
        command(cmd + p.provider + ' ' + p.alias, demo)));
    return box;
  }

  function transfer(job, data, redraw) {
    const github = data.selections.find(s => s.provider === 'github');
    const candidates = data.profiles.filter(p => p.provider !== 'github' && p.status === 'ready' &&
      (p.provider !== job.provider || p.alias !== job.alias || (job.github && github && github.alias !== job.github)));
    const contents = div('dp-stack');
    if (!candidates.length) {
      contents.append(text('Check available profiles in your terminal before choosing a destination.'),
        command('citadel work check --all', data.demo));
      return contents;
    }
    const picker = node('select', 'dp-select');
    picker.setAttribute('aria-label', 'Destination for ' + job.id);
    picker.append(new Option('Choose a destination', ''));
    candidates.forEach((p, i) => picker.append(new Option(provider[p.provider] + ' / ' + p.alias, String(i))));
    const preview = div('dp-stack');
    preview.setAttribute('aria-live', 'polite');
    picker.addEventListener('change', () => {
      preview.replaceChildren();
      if (!picker.value) return;
      const dest = candidates[Number(picker.value)];
      const actor = data.selections.find(s => s.provider === 'github');
      const actorChanged = job.github && (!actor || actor.alias !== job.github);
      preview.append(line(label('Current owner'), mono(job.provider + ' / ' + (job.alias ?? 'removed'))),
        line(label('Destination'), mono(dest.provider + ' / ' + dest.alias)),
        line(label('GitHub actor'), mono(job.github ? actor?.alias ?? 'Unknown' : 'Unpinned')),
        text('The new session can read this checkout. The checkpoint keeps its revision, changed-file count and action status. Review the files before continuing.'),
        text('No chat history, tokens, or prior approvals transfer.'));
      if (job.github && (!actor || actor.status !== 'ready')) {
        preview.append(tag('Verify GitHub first', 'dp-warn'), command('citadel work check', data.demo));
        return;
      }
      if (actorChanged) preview.append(tag('GitHub actor will change', 'dp-warn'));
      if (!dest.selected) preview.append(text('First select the destination for this checkout. Existing checkpoints stay pinned.'),
        command('citadel accounts select ' + dest.provider + ' ' + dest.alias, data.demo));
      preview.append(text('Preview again in your terminal. Confirm only after inspecting the current identity and checkout.'),
        command('citadel work handoff ' + job.id + ' --to ' + dest.provider + (actorChanged ? ' --github' : ''), data.demo));
      if (data.demo) preview.append(button('Simulate handoff', () => {
        for (const p of data.profiles) if (p.provider === dest.provider) p.selected = p === dest;
        data.selections = data.profiles.filter(p => p.selected);
        Object.assign(job, { alias: dest.alias, provider: dest.provider, transfers: job.transfers + 1, next: 'review' });
        for (const j of data.jobs) {
          j.aligned = data.selections.some(p => p.provider === j.provider && p.alias === j.alias);
          if (j.effect !== 'pending') j.status = j.aligned ? 'check before resume' : 'selection changed';
        }
        redraw('Simulated transfer of ' + job.id + ' to ' + dest.alias + '. Other checkpoints kept their owners.');
      }, 'dp-primary'));
    });
    contents.append(picker, preview);
    return contents;
  }

  function checkpoint(job, data, redraw) {
    const owner = provider[job.provider] + ' / ' + (job.alias ?? 'removed');
    const box = card(line(heading(job.id), tag(job.status, tone(job.status))),
      line(mono(owner), text('GitHub · ' + (job.github || 'Unpinned'))),
      text(job.head.slice(0, 9) + ' · ' + job.changed + (job.changed === 1 ? ' changed file' : ' changed files') +
        ' · ' + job.transfers + (job.transfers === 1 ? ' handoff' : ' handoffs') + ' · ' + when(job.at)));
    if (job.closed) return box;
    if (job.effect === 'pending') {
      box.append(text('The result of an external action is unknown. Inspect the destination before continuing. Do not send it again.'),
        details('How to reconcile', text('Save the evidence locally. Record whether the action was applied or absent.'),
          command('citadel work --help', data.demo)));
    } else {
      box.append(line(label('Next step'), mono(job.next)));
      if (job.aligned) box.append(command('citadel work resume ' + job.id, data.demo));
      else box.append(text('Restore the pinned selection or review a handoff before starting a new session.'));
      box.append(details('Preview handoff', transfer(job, data, redraw)));
    }
    return box;
  }

  function accounts(data, refresh) {
    const root = shell('accounts', data.demo, refresh);
    const area = div('dp-stack');
    const status = text('');
    status.setAttribute('role', 'status');
    const choices = ['All', 'Codex', 'Claude', 'GitHub'];
    let filter = 'All';
    function draw(message = '') {
      status.textContent = message;
      if (message) {
        status.tabIndex = -1;
        status.focus();
      }
      const profiles = data.profiles.filter(p => filter === 'All' || provider[p.provider] === filter);
      const profileGrid = div('dp-profiles', ...profiles.map(p => profile(p, data.demo)));
      if (!profiles.length) profileGrid.append(card(heading('No matching profiles'),
        text('Use the terminal to add an isolated coding profile or verify the current GitHub actor.'),
        command('citadel accounts --help', data.demo)));
      const jobs = data.jobs.filter(j => !j.closed);
      const closed = data.jobs.filter(j => j.closed);
      const jobGrid = div('dp-jobs', ...jobs.map(j => checkpoint(j, data, draw)));
      if (!jobs.length) jobGrid.append(card(heading('Save your first checkpoint'),
        text('Pin the project profile, revision and next step. You can pause before an external action and reconcile it later.'),
        command('citadel work --help', data.demo)));
      area.replaceChildren(profileGrid, details('Inspect other local profiles',
        text('The default check covers selected profiles. This optional command shows all local aliases and available quota in this project for 15 minutes.'),
        command('citadel work check --all', data.demo),
        text('Select one interactively with citadel accounts pick codex or citadel accounts pick claude.')),
      line(heading('Open checkpoints'), tag(jobs.length)), jobGrid);
      if (closed.length) area.append(details('Closed checkpoints · ' + closed.length, ...closed.map(j => checkpoint(j, data, draw))));
    }
    const hero = div('dp-focus', div('dp-stack', label('This checkout'), title('Project profiles'),
      text('Pin a job to a coding profile. Verify the GitHub actor separately. A saved status expires after 15 minutes.')),
    command('citadel work check', data.demo));
    root.append(hero, line(choose('Profile provider', choices.map(k => [k, k]), k => { filter = k; draw(); }, filter),
      data.demo ? button('Reset sample', refresh) : null), status, area);
    draw();
    return root;
  }

  return { progress, accounts };
})();
