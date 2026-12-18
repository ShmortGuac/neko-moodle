// Studio uses the normal view nodes so Moodle actions and theme packs stay intact.
window.Studio = (() => {
  const word = (en, ms) => (App.prefs.bm ? ms : en);
  const locale = () => (App.prefs.bm ? 'ms-MY' : 'en-GB');
  const box = (cls, html = '') => {
    const node = document.createElement('div');
    node.className = cls;
    node.innerHTML = html;
    return node;
  };
  function home(root, events) {
    const hero = $('.hero', root),
      tiles = $('.study-tiles', root),
      summary = $('.dash-grid', root);
    const day = new Date();
    const heading = box(
      'welcome',
      `<div><small>${day.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</small><h1></h1></div><button class="btn btn--primary">${Icons.plus} ${word('Open planner', 'Buka perancang')}</button>`,
    );
    $('h1', heading).textContent = $('h1', hero).textContent;
    $('button', heading).onclick = () => App.navigate('study', { tab: 'planner' });
    const board = box('board');
    const week = box(
      'weekPanel card',
      `<div class="weekHead"><h2>${word('Your week', 'Minggu ini')}</h2>
      <button class="btn btn--ghost btn--sm" data-nav="deadlines">${word('All deadlines', 'Tarikh akhir')} ↗</button></div>
      <div class="days"></div><div class="dayList" aria-live="polite"></div>`,
    );
    const schedule = Study.agenda(day, 7, events);
    const dates = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(day);
      d.setDate(day.getDate() + i);
      return { d, items: schedule.filter((x) => StudyCore.day(new Date(x.at)) === StudyCore.day(d)) };
    });
    const days = $('.days', week);
    days.innerHTML = dates
      .map(
        ({ d, items }) =>
          `<button title="${esc(d.toLocaleDateString(locale()))}"><span>${d.toLocaleDateString(locale(), { weekday: 'short' })}</span><strong>${d.getDate()}</strong><i>${'•'.repeat(Math.min(items.length, 3))}</i></button>`,
      )
      .join('');
    function choose(index) {
      Array.from(days.children).forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      const list = $('.dayList', week);
      list.innerHTML =
        dates[index].items
          .map((x) =>
            x.event
              ? App.ui.deadline(x.event)
              : `<button class="localItem"><b>${new Date(x.at).toTimeString().slice(0, 5)}</b><span>${esc(x.name)}</span><small>${x.type === 'class' ? word('Class', 'Kelas') : word('Task', 'Tugasan')}</small></button>`,
          )
          .join('') ||
        `<p class="muted">${word('Nothing scheduled for this day.', 'Tiada aktiviti pada hari ini.')}</p>`;
      $$('.localItem', list).forEach((b) => (b.onclick = () => App.navigate('study', { tab: 'planner' })));
    }
    Array.from(days.children).forEach((b, i) => (b.onclick = () => choose(i)));
    choose(
      Math.max(
        0,
        dates.findIndex((d) => d.items.length),
      ),
    );
    const focus = box(
      'focusPanel',
      `<small>${word('Focus timer', 'Pemasa fokus')}</small>
     <div class="timeRing"><strong id="studioTime"></strong></div>
     <button id="studioStart" class="btn"></button>`,
    );
    $('#studioStart', focus).onclick = Study.toggleTimer;
    focus.prepend($('[data-sculpture]', hero));
    board.append(week, focus);
    hero.replaceWith(heading, board);
    board.after(tiles);
    summary.before(box('metrics'));
    $('.metrics', root).append($('.stats', summary));
    summary.remove();
    const late = events.filter((e) => e.timesort < Date.now() / 1000);
    if (late.length)
      board.before(
        box('late', `<button data-nav="deadlines">${late.length} ${word('overdue', 'lewat')} →</button>`),
      );
    Study.tick();
  }
  function layoutChooser() {
    return `<div class="layoutPick card" data-category="appearance"><h3>${word('Workspace layout', 'Susun atur')}</h3>
    <div>${['Studio', 'Classic']
      .map(
        (name, i) => `<button data-layout="${name}" aria-pressed="${Boolean(i) === !!App.prefs.classic}">
     <span class="diagram"><i></i><i></i><i></i></span><b>${name}</b>
     <small>${i ? word('Sidebar & cards', 'Bar sisi dan kad') : word('Top navigation & weekly agenda', 'Menu atas dan agenda mingguan')}</small></button>`,
      )
      .join('')}</div></div>`;
  }
  function settings(root) {
    $$('[data-layout]', root).forEach(
      (b) =>
        (b.onclick = () => {
          App.prefs.classic = b.dataset.layout === 'Classic';
          App.savePrefs();
          App.reloadTheme();
        }),
    );
    if (App.prefs.classic) return;
    const tabs = {
      appearance: word('Appearance', 'Paparan'),
      account: word('Account', 'Akaun'),
      downloads: word('Downloads', 'Muat turun'),
      about: word('About & updates', 'Maklumat dan kemas kini'),
    };
    const rail = box(
      'rail',
      Object.entries(tabs)
        .map(([k, v]) => `<button data-section="${k}">${v}</button>`)
        .join('') + `<button id="studyPrefs">${word('Study preferences', 'Pilihan belajar')} ↗</button>`,
    );
    const panels = box('panels');
    panels.append(...$$('[data-category]', root));
    $('.settings-grid', root).remove();
    const split = box('split');
    split.append(rail, panels);
    root.append(split);
    const show = (k) => {
      $$('[data-section]', rail).forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.section === k)),
      );
      $$('[data-category]', panels).forEach((p) => (p.hidden = p.dataset.category !== k));
    };
    $$('[data-section]', rail).forEach((b) => (b.onclick = () => show(b.dataset.section)));
    $('#studyPrefs', rail).onclick = () => App.navigate('study', { tab: 'options' });
    show('appearance');
  }
  function course(root) {
    const sections = $$('.section', root);
    if (!sections.length) return;
    const nav = box('rail outline', `<small>${word('Course outline', 'Kandungan kursus')}</small>`);
    sections.forEach((s) => {
      const b = document.createElement('button');
      b.textContent = $('summary span:nth-child(2)', s).textContent;
      b.onclick = () => {
        s.open = true;
        $('summary', s).focus({ preventScroll: true });
        s.scrollIntoView({ block: 'start' });
      };
      nav.append(b);
    });
    const split = box('split');
    split.append(nav, $('.sections', root));
    root.append(split);
  }
  function filter(root, name) {
    const news = name === 'announcements',
      rows = $$(news ? '.discussion' : '.deadline-group', root);
    if (!rows.length) return;
    const labels = news
      ? [word('All', 'Semua'), word('Unread', 'Belum dibaca')]
      : [word('All', 'Semua'), ...rows.map((row) => $('h3', row).innerText)];
    const options = box(
      'filters',
      labels.map((label, i) => `<button aria-pressed="${!i}">${esc(label)}</button>`).join(''),
    );
    const empty = box('muted', word('No unread announcements.', 'Semua pengumuman telah dibaca.'));
    empty.hidden = true;
    $('.page-head', root).after(options, empty);
    $$('button', options).forEach(
      (b, i) =>
        (b.onclick = () => {
          $$('button', options).forEach((btn) => btn.setAttribute('aria-pressed', String(btn === b)));
          rows.forEach(
            (row, j) => (row.hidden = i > 0 && (news ? !row.classList.contains('is-unread') : j !== i - 1)),
          );
          empty.hidden = rows.some((row) => !row.hidden);
        }),
    );
  }
  function finish(root, name, params) {
    if (name === 'settings') return settings(root);
    if (App.prefs.classic) return;
    if (name === 'course') course(root);
    if (name === 'deadlines' || name === 'announcements') filter(root, name);
    if (name === 'study') {
      root.classList.add('split');
      $('.labrow', root).classList.add('rail');
      root.dataset.tab = params.tab || 'planner';
    }
    if (['activity', 'discussion', 'pdf'].includes(name) && root.dataset.module !== 'lesson') {
      const b = document.createElement('button');
      b.className = 'btn btn--ghost btn--sm';
      b.textContent = word('Focus view', 'Mod fokus');
      b.onclick = () => {
        const wide = root.classList.toggle('wide');
        b.textContent = wide ? word('Exit focus', 'Keluar fokus') : word('Focus view', 'Mod fokus');
      };
      $('.page-head', root)?.append(b);
    }
  }
  return { finish, layoutChooser, home };
})();
