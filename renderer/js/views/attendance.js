// Attendance (the mod_attendance plugin) inside NEKO: the sessions around now, marking yourself present, and your totals.
// The plugin has no web service functions for apps. Like the official Moodle app, NEKO asks Moodle for the plugin's
// app pages (tool_mobile_get_content) and reads the sessions, choices and totals out of them.
//
// Moodle decides everything: which sessions you can mark, passwords, allowed networks and the status you get.
// As in the Moodle app, opening the page records sessions that mark you automatically (no password, no choice).
// Teachers take attendance on the website.

// The plugin's English strings that its app pages refer to ({{ 'plugin.mod_attendance.<key>' | translate }}).
const ATTENDANCE_TEXT = {
  attendance_already_submitted: 'Your attendance has already been set.',
  attendance_no_status: 'No valid status was available - you may be too late to record attendance.',
  attendancesuccess: 'Attendance has been successfully taken',
  closed: 'This session is not currently available for self-marking',
  incorrectpasswordshort: 'Incorrect password, attendance not recorded.',
  invalidstatus: 'You have selected an invalid status, please try again',
  preventsharederror: 'Self-marking has been disabled for a session because this device appears to have been used to record attendance for another student.',
  somedisabledstatus: '(Some options have been removed as the session has started.)',
  subnetwrong: 'Attendance can only be recorded from certain locations, and this computer is not on the allowed list.',
  sessionscompleted: 'Taken sessions',
  pointssessionscompleted: 'Points over taken sessions',
  percentagesessionscompleted: 'Percentage over taken sessions',
  sessionstotal: 'Total number of sessions',
  percentageallsessions: 'Percentage over all sessions',
  maxpossiblepoints: 'Maximum possible points',
  maxpossiblepercentage: 'Maximum possible percentage',
};
// Totals worth showing, in order. (The plugin's "Points over all sessions" row shows the wrong number, so it's left out.)
const ATTENDANCE_FACTS = ['sessionscompleted', 'percentagesessionscompleted', 'pointssessionscompleted', 'sessionstotal', 'percentageallsessions', 'maxpossiblepercentage'];
// Messages that mean "not recorded, try again" on the marking form.
const ATTENDANCE_RETRY = new Set(['incorrectpasswordshort', 'invalidstatus', 'attendance_no_status', 'subnetwrong', 'closed', 'preventsharederror']);

const attendanceText = (key) => ATTENDANCE_TEXT[key] || titleCase(key.replace(/_/g, ' '));

Views.attendance = {
  // One of the plugin's app pages, as HTML. appversioncode picks the plugin's current templates.
  async page(method, args) {
    const all = { appversioncode: 50000, applang: 'en', timestamp: Math.floor(Date.now() / 1000), ...args };
    const res = await App.call('tool_mobile_get_content', {
      component: 'mod_attendance',
      method,
      args: Object.entries(all).map(([name, value]) => ({ name, value: String(value ?? '') })),
    });
    const html = res?.templates?.[0]?.html;
    if (typeof html !== 'string') throw new Error('Moodle didn\'t send the attendance page.');
    return new DOMParser().parseFromString(html, 'text/html');
  },

  // Keys of the plugin's messages in a page ({{ 'plugin.mod_attendance.<key>' | translate }}).
  messageKey: (el) => (el?.textContent.match(/plugin\.mod_attendance\.([a-z0-9_]+)/) || [])[1],

  // The main page: sessions (time, group, your status, or a session id when you can mark it), totals, messages, intro.
  readView(doc) {
    const sessions = [...doc.querySelectorAll('.attendance_mobile_view_page > ion-item')]
      .filter((item) => item.querySelector('h2'))
      .map((item) => {
        const [group = '', status = ''] = [...item.querySelectorAll('h3')].map((h) => h.textContent.trim());
        const button = item.querySelector('ion-button');
        const sessid = Number((button?.getAttribute('[args]') || '').match(/sessid:\s*(\d+)/)?.[1]) || null;
        return { time: item.querySelector('h2').textContent.trim(), group, status, sessid, teacher: button?.getAttribute('method') === 'mobile_teacher_form' };
      });
    const totals = [...doc.querySelectorAll('ion-row')].map((row) => {
      const [label, value] = row.querySelectorAll('ion-col');
      return [Views.attendance.messageKey(label), value?.textContent.trim() ?? ''];
    }).filter(([key]) => key);
    return {
      sessions,
      totals: Object.fromEntries(totals),
      messages: [...doc.querySelectorAll('.messages')].map(Views.attendance.messageKey).filter(Boolean),
      intro: doc.querySelector('core-course-module-info')?.getAttribute('description') || '',
    };
  },

  // The marking form: the statuses you may pick, whether a password is needed, and why you can't mark (messages).
  readForm(doc) {
    return {
      statuses: [...doc.querySelectorAll('ion-radio')].map((r) => ({ id: r.getAttribute('value'), label: r.textContent.trim() })),
      password: !!doc.querySelector('ion-input[name="studentpass"]'),
      canSubmit: !!doc.querySelector('ion-button[method="mobile_view_activity"]'),
      someDisabled: /plugin\.mod_attendance\.somedisabledstatus/.test(doc.body.innerHTML),
      messages: [...doc.querySelectorAll('.messages')].map(Views.attendance.messageKey).filter(Boolean),
    };
  },

  // Called by Views.activity for attendance modules.
  async render(root, mod, head, params, ctx) {
    const base = { cmid: mod.id, courseid: params.courseId };
    let view;
    try {
      view = Views.attendance.readView(await Views.attendance.page('mobile_view_activity', base));
    } catch (e) {
      if (!ctx.isCurrent() || App.handleAuthError(e)) return;
      root.innerHTML = `${head}
        <article class="card assign-card">
          <div class="card__head"><h3 class="card__title">${Icons.alert} Attendance isn't available in NEKO here</h3></div>
          <div class="card__body">
            <p class="muted lesson-start__text">${esc(brandName())} doesn't let apps open this attendance, so mark it on the website instead.</p>
            <p class="muted" style="font-size:12px">${esc(e.message)}</p>
            ${mod.url ? `<div class="toolbar"><button class="btn btn--primary" data-url="${esc(mod.url)}">${Icons.external} Open on ${esc(brandName())}</button></div>` : ''}
          </div>
        </article>`;
      return;
    }
    if (!ctx.isCurrent()) return;
    const intro = stripHtml(view.intro) || /<img/i.test(view.intro) ? await neko.rewriteHtml(view.intro).catch(() => '') : '';
    if (!ctx.isCurrent()) return;
    const state = { root, mod, head, base, view, intro, ctx };
    Views.attendance.draw(state);
    root.addEventListener('click', (e) => {
      const mark = e.target.closest('[data-mark]');
      if (mark) Views.attendance.mark(state, Number(mark.dataset.mark), mark);
    });
  },

  draw(s) {
    const { view } = s;
    const facts = ATTENDANCE_FACTS.filter((k) => view.totals[k] !== undefined && view.totals[k] !== '').map((k) => [attendanceText(k), view.totals[k]]);
    const site = App.user.site;
    const row = (sess) => {
      const action = sess.status
        ? `<span class="chip chip--ok">${Icons.check} ${esc(sess.status)}</span>`
        : sess.teacher && sess.sessid
          ? `<button class="btn btn--ghost btn--sm" data-url="${esc(`${site}/mod/attendance/take.php?id=${s.mod.id}&sessionid=${sess.sessid}&grouptype=0`)}">${Icons.external} Take attendance</button>`
          : sess.sessid
            ? `<button class="btn btn--primary btn--sm" data-mark="${sess.sessid}">${Icons.check} Mark attendance</button>`
            : `<span class="chip">Not marked</span>`;
      return `
        <div class="att-session">
          <div><b>${esc(sess.time)}</b>${sess.group ? `<span>${esc(sess.group)}</span>` : ''}</div>
          ${action}
        </div>`;
    };
    s.root.innerHTML = `
      ${s.head}
      ${facts.length ? `<div class="facts card">${facts.map(([label, value]) => `<div class="fact"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}</div>` : ''}
      <article class="card assign-card">
        <div class="card__head"><h3 class="card__title">${Icons.clock} Sessions now</h3></div>
        <div class="card__body">
          ${Views.lesson.notesHTML(view.messages.map(attendanceText))}
          ${view.sessions.length ? `<div class="att-sessions">${view.sessions.map(row).join('')}</div>` : `
            <p class="muted lesson-start__text">No sessions to mark right now. Sessions show up here from a little before they start until shortly after, like in the Moodle app.</p>`}
          ${s.mod.url ? `<div class="toolbar" style="margin-top:14px"><button class="btn btn--ghost btn--sm" data-url="${esc(s.mod.url)}">${Icons.external} Full report on ${esc(brandName())}</button></div>` : ''}
        </div>
      </article>
      ${s.intro ? `
        <article class="card assign-card">
          <div class="card__head"><h3 class="card__title">${Icons.info} About</h3></div>
          <div class="card__body"><div id="attIntro"></div></div>
        </article>` : ''}`;
    if (s.intro) mountHtml($('#attIntro', s.root), s.intro);
  },

  // Marking yourself: Moodle's form says which statuses you may pick and whether there's a password.
  async mark(s, sessid, button) {
    button.disabled = true;
    let form;
    try {
      form = Views.attendance.readForm(await Views.attendance.page('mobile_user_form', { ...s.base, sessid }));
    } catch (e) {
      button.disabled = false;
      if (App.handleAuthError(e)) return;
      return toast('Could not open the session', { type: 'error', message: e.message });
    }
    button.disabled = false;
    if (!form.canSubmit) {
      return toast('You can\'t mark this session', { type: 'error', message: form.messages.map(attendanceText).join(' ') || 'Moodle didn\'t allow it.' });
    }
    const sess = s.view.sessions.find((x) => x.sessid === sessid);
    const view = await Views.attendance.formModal(sess, form, async ({ status, password }) => {
      const after = Views.attendance.readView(await Views.attendance.page('mobile_view_activity', { ...s.base, sessid, status, studentpass: password }));
      const problem = after.messages.find((m) => ATTENDANCE_RETRY.has(m));
      if (problem) throw new Error(attendanceText(problem));
      return after;
    });
    if (!view || !s.ctx.isCurrent()) return;
    s.view = view;
    Views.attendance.draw(s);
    const now = view.sessions.find((x) => x.time === sess?.time && x.group === sess?.group);
    if (now?.status) toast('Attendance recorded', { type: 'ok', message: `${now.time}: ${now.status}` });
    else toast('Sent to Moodle', { message: 'Check the session list to see what was recorded.' });
  },

  // Pick a status (and type the password if there is one). `send` records it; the modal shows Moodle's answer if it fails.
  formModal(sess, form, send) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'modal';
      wrap.innerHTML = `
        <form class="modal__box card">
          <h3>Mark attendance</h3>
          <p class="modal__hint">${esc([sess?.time, sess?.group].filter(Boolean).join(' · '))}</p>
          ${form.statuses.length ? `<div class="att-choices">${form.statuses.map((st, i) => `
            <label class="att-choice"><input type="radio" name="status" value="${esc(st.id)}" ${i === 0 ? 'required' : ''}> <span>${esc(st.label)}</span></label>`).join('')}</div>` : ''}
          ${form.someDisabled ? `<p class="modal__hint">${esc(attendanceText('somedisabledstatus'))}</p>` : ''}
          ${form.password ? `<label class="field"><span>Password</span><input class="input" name="password" autocomplete="off" required></label>
            <p class="modal__hint">Your lecturer gives this out in class.</p>` : ''}
          <p class="modal__error" hidden></p>
          <div class="modal__actions">
            <button type="button" class="btn btn--ghost" data-cancel>Cancel</button>
            <button class="btn btn--primary" data-ok>Submit attendance</button>
          </div>
        </form>`;
      const error = wrap.querySelector('.modal__error');
      const close = (result) => { wrap.remove(); resolve(result); };
      wrap.querySelector('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const data = new FormData(e.target);
        const ok = wrap.querySelector('[data-ok]');
        ok.disabled = true;
        error.hidden = true;
        try {
          close(await send({ status: data.get('status') || '', password: (data.get('password') || '').trim() }));
        } catch (err) {
          if (App.handleAuthError(err)) return close(null);
          error.textContent = err.message || String(err);
          error.hidden = false;
          ok.disabled = false;
        }
      });
      wrap.querySelector('[data-cancel]').addEventListener('click', () => close(null));
      wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
      document.body.append(wrap);
      wrap.querySelector('input')?.focus();
    });
  },
};
