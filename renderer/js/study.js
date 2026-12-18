(() => {
  const C = StudyCore;
  let state,
    key,
    month,
    focusEnd = 0,
    resting = false;
  const prefs = App.prefs;
  const L = (en, ms) => (prefs.bm ? ms : en);
  const pages = {
    planner: ['Planner', 'Perancang'],
    notes: ['Notes', 'Nota'],
    grades: ['Grades', 'Markah'],
    ai: ['AI study', 'Belajar dengan AI'],
    find: ['Search', 'Cari'],
    options: ['Preferences', 'Pilihan'],
  };
  const label = (id) => L(...pages[id]);
  NAV.splice(3, 0, { id: 'study', icon: 'star', label: 'Study' });
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      toast(L('Storage full. Changes are temporary.', 'Storan penuh. Perubahan sementara.'));
    }
  }
  const go = (tab = 'planner') => App.navigate('study', { tab });
  const btn = (action, text) =>
    `<button class="btn btn--ghost btn--sm" data-do="${action}">${esc(text)}</button>`;
  const card = (title, body) => `<section class="card lab"><h3>${esc(title)}</h3>${body}</section>`;
  const row = (body) => `<div class="labrow">${body}</div>`;
  const field = (name, title, type = 'text', extra = '') =>
    `<label>${title}<input name="${name}" type="${type}" required ${extra}></label>`;
  const form = (type, body) =>
    `<form data-kind="${type}">${body}<button class="btn btn--primary">${L('Add', 'Tambah')}</button></form>`;
  const days = () => L('Sun Mon Tue Wed Thu Fri Sat', 'Ahd Isn Sel Rab Kha Jum Sab').split(' ');
  const agenda = (start = new Date(), days = 7, events = App.cache.events || []) => C.agenda(events, state.items, start, days);
  const fmt = (at) =>
    new Date(at).toLocaleString(prefs.bm ? 'ms-MY' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const records = (type) => state.items.filter((x) => x.type === type);
  const listing = (type) =>
    records(type)
      .map((x) =>
        row(
          (type === 'task' ? btn('done:' + x.id, x.done ? '✓' : '○') : '') +
            `<div class="grow"><b>${esc(x.name)}</b> ${esc(x.date ? fmt(x.date) : x.time ? days()[x.day] + ' ' + x.time : x.credits ? x.credits + ' × ' + x.points : x.course)}
 ${x.body ? '<p>' + esc(x.body) + '</p>' : ''}</div>` +
            btn('remove:' + x.id, L('Delete', 'Padam')),
        ),
      )
      .join('');
  function appearance() {
    document.body.classList.toggle('small-ui', !!prefs.compact);
    document.body.classList.toggle('fold', !!prefs.fold);
    document.body.style.setProperty('--accent', prefs.accent || '');
    document.body.style.setProperty('--glass', (prefs.opacity || 95) + '%');
    $('.backdrop').style.backgroundSize = 'cover';
    $('.backdrop').style.backgroundImage = prefs.paper ? 'url("' + prefs.paper + '")' : '';
    document.documentElement.lang = prefs.bm ? 'ms' : 'en';
  }
  window.Study = {
    agenda, toggleTimer, tick,
    start(user) {
      key = 'study:' + JSON.stringify([user.site, user.userid]);
      state = JSON.parse(localStorage.getItem(key) || 'null') || {
        items: [],
        pins: [],
        alerts: {},
        minutes: 0,
      };
      focusEnd = 0;
      resting = false;
      month = new Date();
      month.setDate(1);
      if (prefs.tray) neko.study('tray', true).catch((e) => toast(e.message));
    },
    profiles(root) {
      const box = document.createElement('div');
      (prefs.profiles || []).forEach((p) => {
        const b = document.createElement('button');
        b.className = 'btn btn--ghost btn--sm';
        b.textContent = p.username + ' · ' + p.site;
        b.onclick = () => {
          $('#site', root).value = p.site;
          $('#username', root).value = p.username;
          $('#site', root).dispatchEvent(new Event('change'));
        };
        box.append(b);
      });
      if (prefs.offlineKey) {
        const notes = document.createElement('button');
        notes.textContent = L('Offline notes', 'Nota luar talian');
        notes.className = 'btn btn--ghost btn--sm';
        notes.onclick = () => {
          const snapshot = JSON.parse(localStorage.getItem(prefs.offlineKey) || '{}');
          const dialog = document.createElement('dialog');
          dialog.className = 'lab';
          dialog.innerHTML =
            btn('close', L('Close', 'Tutup')) +
            (snapshot.items || [])
              .filter((x) => x.type === 'note')
              .map((x) => card(x.course + ' · ' + x.name, '<p>' + esc(x.body) + '</p>'))
              .join('');
          dialog.onclose = () => dialog.remove();
          $('button', dialog).onclick = () => dialog.close();
          root.append(dialog);
          dialog.showModal();
        };
        box.append(notes);
      }
      const offline = document.createElement('button');
      offline.textContent = L('Downloaded files', 'Fail dimuat turun');
      offline.className = 'btn btn--ghost btn--sm';
      offline.onclick = () => neko.openDownloads();
      box.append(offline);
      $('#loginFoot', root).before(box);
    },
    shell() {
      appearance();
      const ms = ['Utama', 'Kursus', 'Tarikh akhir', 'Belajar', 'Pengumuman', 'Tetapan'];
      $$('.nav button').forEach((b, i) => {
        if (prefs.bm) $('span', b).textContent = ms[i];
        b.title = $('span', b).textContent;
      });
      $('.topbar').insertAdjacentHTML('afterbegin', btn('fold', '☰'));
      $('#refreshBtn').insertAdjacentHTML(
        'beforebegin',
        btn('find', label('find') + '   Ctrl K') + btn('timer', '25:00'),
      );
      $('.topbar').addEventListener('click', (e) => {
        const a = e.target.closest('[data-do]')?.dataset.do;
        if (a === 'fold') {
          prefs.fold = !prefs.fold;
          App.savePrefs();
          appearance();
        }
        if (a === 'find') go('find');
        if (a === 'timer') toggleTimer();
      });
      tick();
    },
    dashboard(root, courses) {
      const tiles = {
        planner: [records('task').filter((x) => !x.done).length, L('Open tasks', 'Tugasan aktif')],
        notes: [records('note').length, label('notes')],
        grades: [C.gpa(records('grade'))?.toFixed(2) || '—', L('Semester GPA', 'GPA semester')],
        ai: [state.minutes + ' min', L('Focus time', 'Masa fokus')],
      };
      const order = state.order || Object.keys(tiles);
      const wrap = document.createElement('div');
      wrap.className = 'study-tiles';
      wrap.innerHTML = order
        .map(
          (id) =>
            `<button draggable="true" data-tile="${id}"><strong>${tiles[id][0]}</strong>${tiles[id][1]}</button>`,
        )
        .join('');
      let from;
      for (const b of wrap.children) {
        b.onclick = () => go(b.dataset.tile);
        b.ondragstart = (e) => {
          from = b.dataset.tile;
          e.dataTransfer.setData('text/plain', from);
        };
        b.ondragover = (e) => e.preventDefault();
        b.ondrop = (e) => {
          e.preventDefault();
          if (!from) return;
          order.splice(order.indexOf(from), 1);
          order.splice(order.indexOf(b.dataset.tile), 0, from);
          state.order = order;
          save();
          App.navigate('dashboard', {}, { push: false });
        };
      }
      $('.hero', root).after(wrap);
      const pins = courses.filter((c) => state.pins.includes(c.id));
      if (pins.length)
        wrap.insertAdjacentHTML(
          'afterend',
          '<h3>★ ' +
            L('Favourites', 'Kegemaran') +
            '</h3><div class="course-grid">' +
            pins.map(App.ui.courseCard).join('') +
            '</div>',
        );
    },
  };
  function toggleTimer() {
    if (focusEnd) focusEnd = 0;
    else focusEnd = Date.now() + (resting ? 5 : 25) * 60000;
    tick();
  }
  function alertUser(text) {
    toast(text);
    if (prefs.notify) neko.study('notify', text).catch(() => {});
  }
  function tick() {
    if (!App.user) return;
    if (focusEnd && focusEnd <= Date.now()) {
      if (!resting) {
        state.minutes += 25;
        save();
      }
      resting = !resting;
      focusEnd = 0;
      alertUser(resting ? L('Time for a break', 'Masa berehat') : L('Ready to focus', 'Masa belajar'));
    }
    const n = focusEnd ? Math.ceil((focusEnd - Date.now()) / 1000) : resting ? 300 : 1500;
    const face = $('#studioTime');
    if (face) {
      face.textContent = Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
      face.parentElement.style.setProperty('--angle', 360 * n / (resting ? 300 : 1500) + 'deg');
      $('#studioStart').textContent = focusEnd ? L('Reset', 'Set semula') : resting ? L('Start break', 'Mula rehat') : L('Start focus', 'Mula fokus');
      const minutes = $('.study-tiles [data-tile="ai"] strong');
      if (minutes) minutes.textContent = state.minutes + ' min';
    }
    const b = $('[data-do="timer"]');
    if (b) {
      b.textContent = (focusEnd ? '■ ' : '▷ ') + Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
      b.title = L('Start / reset Pomodoro', 'Mula / tetapkan semula Pomodoro');
    }
  }
  setInterval(tick, 1000);
  function reminders() {
    if (!App.user || !prefs.notify) return;
    for (const id in state.alerts) if (state.alerts[id] < Date.now()) delete state.alerts[id];
    const now = Date.now();
    for (const item of agenda()) {
      const limit = C.reminder(item, now),
        id = [item.event?.id || item.id, item.at, limit].join('/');
      if (limit && !state.alerts[id]) {
        state.alerts[id] = item.at;
        alertUser(item.name + ' · ' + fmt(item.at));
        save();
      }
    }
  }
  setInterval(reminders, 60000);
  setInterval(async () => {
    if (!App.user || !prefs.sync) return;
    const user = App.user;
    try {
      const events = await App.getEvents(true);
      if (user !== App.user) return;
      App.updateBadge(events);
      reminders();
      if (['dashboard', 'deadlines'].includes(App.current?.name)) App.refresh();
    } catch (e) {
      App.handleAuthError(e);
    }
  }, 900000);
  document.addEventListener('keydown', (e) => {
    if (App.user && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      go('find');
    }
  });
  function calendar() {
    const start = new Date(month);
    start.setDate(1 - start.getDay());
    const events = agenda(start, 42);
    const cells = Array.from({ length: 42 }, (_, i) => {
      const day = new Date(start);
      day.setDate(start.getDate() + i);
      const items = events.filter((x) => C.day(new Date(x.at)) === C.day(day));
      return `<div class="${day.getMonth() === month.getMonth() ? '' : 'dim'} ${C.day(day) === C.day(new Date()) ? 'today' : ''}"><b>${day.getDate()}</b>${items.map((x) => `<small>${esc(new Date(x.at).toTimeString().slice(0, 5) + ' ' + x.name)}</small>`).join('')}</div>`;
    });
    return card(
      month.toLocaleDateString(prefs.bm ? 'ms-MY' : 'en-GB', { month: 'long', year: 'numeric' }),
      row(btn('prev', '‹') + btn('today', L('Today', 'Hari ini')) + btn('next', '›')) +
        '<div class="month">' +
        days()
          .map((x) => '<b>' + x + '</b>')
          .join('') +
        cells.join('') +
        '</div>',
    );
  }
  function planner() {
    return (
      '<div id="calendar">' +
      calendar() +
      '</div>' +
      card(
        L('Tasks', 'Tugasan'),
        form(
          'task',
          field('name', L('Task', 'Tugasan')) + field('date', L('Due', 'Tarikh akhir'), 'datetime-local'),
        ) + listing('task'),
      ) +
      card(
        L('Weekly classes', 'Kelas mingguan'),
        form(
          'class',
          field('name', L('Class / room', 'Kelas / bilik')) +
            '<select name="day">' +
            days()
              .map((d, i) => `<option value="${i}">${d}</option>`)
              .join('') +
            '</select>' +
            field('time', L('Time', 'Masa'), 'time'),
        ) + listing('class'),
      ) +
      card(L('Pin to dashboard', 'Semat di halaman utama'), '<div id="pins"></div>')
    );
  }
  function grades() {
    const rows = records('grade'),
      gpa = C.gpa(rows);
    return (
      card(L('Moodle course totals', 'Markah keseluruhan kursus'), '<div id="totals">…</div>') +
      card(
        'GPA · ' + (gpa?.toFixed(2) || '—'),
        form(
          'grade',
          field('name', L('Subject', 'Subjek')) +
            field('credits', L('Credits', 'Kredit'), 'number', 'min="0.01" step="any"') +
            field('points', L('Grade points', 'Mata gred'), 'number', 'min="0" max="4" step="any"'),
        ) +
          listing('grade') +
          '<form id="target">' +
          field('prev', L('Previous CGPA', 'CGPA lalu'), 'number', 'min="0" max="4" step="any"') +
          field('count', L('Previous credits', 'Kredit lalu'), 'number', 'min="0" step="any"') +
          field('goal', L('Target CGPA', 'Sasaran CGPA'), 'number', 'min="0" max="4" step="any"') +
          '<button class="btn btn--primary">' +
          L('Calculate', 'Kira') +
          '</button></form><output id="result"></output>',
      )
    );
  }
  function ai() {
    const modes = [
      'Summarize the material',
      'Create a practice quiz with answers at the end',
      'Make question and answer flashcards',
      'Answer the question using only the source',
      'Plan study sessions around these deadlines',
      'Break this assignment into a checklist',
    ];
    return card(
      'Ollama · localhost',
      `<p>${L('Choose an installed local model. PDF import reads the first 18,000 characters. Review answers for errors.', 'Pilih model tempatan. Import PDF membaca 18,000 aksara pertama. Semak jawapan AI.')}</p>
 <input id="model" value="${esc(prefs.model || 'llama3.2')}">
 <select id="mode">${modes.map((x, i) => `<option value="${x}">${L(x, ['Ringkasan', 'Kuiz', 'Kad imbas', 'Soal jawab', 'Jadual belajar', 'Pecahan tugasan'][i])}</option>`).join('')}</select>
 <input type="file" id="pdf" accept=".pdf">
 ${btn('agenda', L('Insert deadlines', 'Masukkan tarikh akhir'))}
 <textarea id="source" maxlength="18000" rows="9" placeholder="${L('Paste notes or import PDF', 'Tampal nota atau import PDF')}"></textarea>
 <input id="question" placeholder="${L('Question', 'Soalan')}"> ${btn('run', L('Generate', 'Jana'))}<p id="answer"></p>`,
    );
  }
  function options() {
    const switches = {
      bm: 'Bahasa Melayu',
      notify: L('Desktop reminders', 'Peringatan desktop'),
      sync: L('Sync deadlines every 15 minutes', 'Segerak setiap 15 minit'),
      compact: L('Compact layout', 'Paparan padat'),
      tray: L('Minimize to tray', 'Minimumkan ke dulang sistem'),
      startup: L('Start with Windows', 'Buka semasa Windows bermula'),
    };
    return (
      card(
        label('options'),
        Object.entries(switches)
          .map(([k, v]) =>
            row(
              `<label><input type="checkbox" data-option="${k}" ${prefs[k] ? 'checked' : ''}> ${v}</label>`,
            ),
          )
          .join('') +
          row(`<label>${L('Accent', 'Warna')} <input type="color" data-option="accent" value="${esc(prefs.accent || '#198c86')}"></label>
 <label>${L('Opacity', 'Kelegapan')} <input type="range" min="55" max="100" data-option="opacity" value="${prefs.opacity || 95}"></label>`) +
          row(
            '<label>Wallpaper <input type="file" accept="image/png,image/jpeg" id="paper"></label>' +
              btn('reset', L('Reset style', 'Set semula gaya')),
          ),
      ) +
      card(
        L('Profiles', 'Profil'),
        L(
          'Save site and username on this device. Sign in again to switch.',
          'Simpan laman dan nama pengguna pada peranti ini. Log masuk semula untuk bertukar.',
        ) +
          row(
            btn('remember', L('Save profile', 'Simpan profil')) +
              btn('switch', L('Switch account', 'Tukar akaun')) +
              btn('forget', L('Forget profiles', 'Lupakan profil')),
          ),
      ) +
      card(
        L('Offline files', 'Fail luar talian'),
        btn('files', L('Open downloads', 'Buka muat turun')) +
          btn(
            'offline',
            prefs.offlineKey === key
              ? L('Hide notes on login screen', 'Sembunyikan nota pada skrin log masuk')
              : L(
                  'Show my notes without login on this device',
                  'Papar nota saya tanpa log masuk pada peranti ini',
                ),
          ),
      )
    );
  }
  async function search(root, ctx) {
    const input = $('#query', root),
      out = $('#matches', root);
    input.focus();
    const index = records('note').map((x) => [x.name + ' ' + x.course + ' ' + x.body, btn('notes', x.name)]);
    const draw = () => {
      const q = input.value.toLowerCase().trim();
      out.innerHTML =
        index
          .filter(([s]) => s.toLowerCase().includes(q))
          .slice(0, 80)
          .map((x) => row(x[1]))
          .join('') || '—';
    };
    input.oninput = draw;
    const courses = await App.getCourses();
    for (const c of courses)
      index.push([
        c.fullname,
        `<button class="btn btn--ghost" data-course="${+c.id}">${esc(c.fullname)}</button>`,
      ]);
    draw();
    let missed = 0;
    for (const c of courses) {
      if (!ctx.isCurrent()) return;
      try {
        const sections = await App.getCourseContents(c.id);
        for (const s of sections)
          for (const m of s.modules || []) {
            const text = [c.shortname, m.name, ...(m.contents || []).map((f) => f.filename)]
              .filter(Boolean)
              .join(' · ');
            index.push([
              text,
              `<button class="btn btn--ghost" data-open-activity="${+c.id}:${+m.id}">${esc(text)}</button>`,
            ]);
          }
      } catch (e) {
        if (App.handleAuthError(e)) return;
        missed++;
      }
      draw();
    }
    $('#status', root).textContent = missed
      ? missed + L(' courses unavailable', ' kursus tidak tersedia')
      : '';
  }
  Views.study = {
    title: () => L('Study', 'Belajar'),
    async render(root, { tab = 'planner' }, ctx) {
      root.innerHTML =
        '<div class="labrow">' +
        Object.keys(pages)
          .map((k) => btn(k, label(k)))
          .join('') +
        '</div><div id="panel"></div>';
      $('[data-do="' + tab + '"]', root).classList.replace('btn--ghost', 'btn--primary');
      window.Studio?.finish(root, 'study', { tab });
      const panel = $('#panel', root);
      const redraw = () => App.navigate('study', { tab }, { push: false });
      panel.innerHTML = {
        planner,
        grades,
        ai,
        options,
        notes: () =>
          card(
            label(tab),
            form(
              'note',
              field('course', L('Course', 'Kursus')) +
                field('name', L('Title', 'Tajuk')) +
                '<textarea name="body" required rows="5"></textarea>',
            ) + listing('note'),
          ),
        find: () =>
          card(
            label(tab),
            '<input type="search" id="query" placeholder="Ctrl K"><span id="status">…</span><div id="matches"></div>',
          ),
      }[tab]();
      root.onsubmit = (e) => {
        e.preventDefault();
        const f = e.target,
          d = Object.fromEntries(new FormData(f));
        if (f.id === 'target') {
          const rows = records('grade'),
            credits = rows.reduce((a, b) => a + Number(b.credits), 0);
          const need = (d.goal * (credits + Number(d.count)) - d.prev * d.count) / credits;
          $('#result', root).textContent = credits
            ? 'CGPA ' +
              C.gpa([...rows, { credits: d.count, points: d.prev }]).toFixed(2) +
              ' · ' +
              L('Required GPA', 'GPA diperlukan') +
              ' ' +
              Math.max(0, need).toFixed(2) +
              (need > 4 ? ' (> 4.00)' : '')
            : L('Add a subject first', 'Tambah subjek dahulu');
          return;
        }
        state.items.push({ ...d, id: crypto.randomUUID(), type: f.dataset.kind });
        save();
        redraw();
      };
      root.onclick = async (e) => {
        const b = e.target.closest('[data-do]');
        if (!b) return;
        const [a, id] = b.dataset.do.split(':');
        if (Object.hasOwn(pages, a)) return go(a);
        if (['prev', 'today', 'next'].includes(a)) {
          if (a === 'today') {
            month = new Date();
            month.setDate(1);
          } else month.setMonth(month.getMonth() + (a === 'prev' ? -1 : 1));
          $('#calendar', root).innerHTML = calendar();
          return;
        }
        if (a === 'remove' || a === 'done') {
          if (a === 'remove') {
            if (!confirm(L('Delete this entry?', 'Padam entri ini?'))) return;
            state.items = state.items.filter((x) => x.id !== id);
          } else {
            const item = state.items.find((x) => x.id === id);
            item.done = !item.done;
          }
          save();
          return redraw();
        }
        if (a === 'pin') {
          const has = state.pins.includes(+id);
          state.pins = has ? state.pins.filter((x) => x !== +id) : [...state.pins, +id];
          save();
          b.textContent = has ? '☆' : '★';
          return;
        }
        if (a === 'offline') {
          prefs.offlineKey = prefs.offlineKey === key ? null : key;
          App.savePrefs();
          return redraw();
        }
        if (a === 'files') return neko.openDownloads();
        if (a === 'switch') return App.signOut();
        if (a === 'remember') {
          const { username, site } = App.user;
          prefs.profiles = [
            ...(prefs.profiles || []).filter((p) => p.site !== site || p.username !== username),
            { username, site },
          ];
          toast(L('Saved', 'Disimpan'));
        }
        if (a === 'forget') {
          prefs.profiles = [];
          toast(L('Cleared', 'Dipadam'));
        }
        if (a === 'reset') {
          prefs.paper = prefs.accent = prefs.opacity = null;
          appearance();
          redraw();
        }
        if (a === 'agenda')
          $('#source', root).value = agenda()
            .map((x) => fmt(x.at) + ' ' + x.name)
            .join('\n');
        if (a === 'run') {
          const answer = $('#answer', root);
          prefs.model = $('#model', root).value.trim();
          const prompt =
            $('#mode', root).value +
            L(' in English', ' in Bahasa Melayu') +
            '\n' +
            $('#question', root).value +
            '\nSource:\n' +
            $('#source', root).value;
          b.disabled = true;
          answer.textContent = '…';
          try {
            answer.textContent = await neko.study('ai', { model: prefs.model, prompt });
          } catch (err) {
            answer.textContent = 'Ollama · ' + err.message;
          } finally {
            b.disabled = false;
          }
        }
        App.savePrefs();
      };
      root.onchange = async (e) => {
        const el = e.target,
          k = el.dataset.option,
          file = el.files?.[0];
        try {
          if (k) {
            const val = el.type === 'checkbox' ? el.checked : el.value;
            if (['tray', 'startup'].includes(k)) await neko.study(k, val);
            prefs[k] = val;
            App.savePrefs();
            appearance();
            if (k === 'bm') {
              App.showShell();
              App.updateBadge(App.cache.events);
              App.updateNewsBadge(App.cache.announcements);
              redraw();
            }
            if (k === 'notify') reminders();
          }
          if (el.id === 'pdf' && file) {
            if (file.size > 25000000) throw Error('25 MB max');
            $('#source', root).value = await neko.study('pdf', new Uint8Array(await file.arrayBuffer()));
          }
          if (el.id === 'paper' && file) {
            if (file.size > 900000 || !['image/png', 'image/jpeg'].includes(file.type))
              throw Error('PNG / JPEG · 900 KB max');
            const reader = new FileReader();
            reader.onload = () => {
              prefs.paper = reader.result;
              App.savePrefs();
              appearance();
            };
            reader.readAsDataURL(file);
          }
        } catch (err) {
          el.checked = !el.checked;
          toast(err.message);
        }
      };
      if (tab === 'find') return search(root, ctx);
      if (tab === 'planner') {
        App.getEvents()
          .then(() => {
            if (ctx.isCurrent()) $('#calendar', root).innerHTML = calendar();
          })
          .catch((e) => toast(e.message));
        const courses = await App.getCourses();
        $('#pins', root).innerHTML = courses
          .map((c) => row(btn('pin:' + c.id, state.pins.includes(c.id) ? '★' : '☆') + esc(c.fullname)))
          .join('');
      }
      if (tab === 'grades') {
        const out = $('#totals', root);
        try {
          const courses = await App.getCourses();
          const res = await App.call('gradereport_overview_get_course_grades', { userid: App.user.userid });
          out.innerHTML =
            res.grades
              .map((g) => {
                const name = courses.find((c) => c.id === g.courseid)?.fullname || g.courseid;
                const grade = stripHtml(String(g.grade ?? '—'));
                const percent = grade.match(/([\d.]+)\s*%/);
                const score = percent ? Number(percent[1]) : Number(g.rawgrade);
                const max = percent ? 100 : Number(g.grademax);
                return row(
                  '<b class="grow">' +
                    esc(name) +
                    '</b>' +
                    (max > 0 && Number.isFinite(score)
                      ? '<progress max="' + max + '" value="' + score + '"></progress>'
                      : '') +
                    esc(grade),
                );
              })
              .join('') || '—';
        } catch (e) {
          out.textContent = e.message;
        }
      }
    },
  };
})();
