// Moodle's calendar: a month grid and the chosen day's events. Used by the Calendar page and the dashboard block.
// Colour groups: common activities each get their own colour, other events go by who they're for.
const CAL_KINDS = {
  assign: 'Assignment due', quiz: 'Quiz', forum: 'Forum', lesson: 'Lesson', activity: 'Other activity',
  course: 'Course event', group: 'Group event', user: 'Personal', site: 'Site event', category: 'Category event', other: 'Event',
};

const Calendar = {
  // Draws a month into el and handles its buttons. mini: the dashboard's small version (dots instead of names).
  mount(el, { mini = false, force = false } = {}) {
    const now = new Date();
    const state = { year: now.getFullYear(), month: now.getMonth() + 1, selected: Calendar.key(now), force };

    const load = async () => {
      const { year, month } = state;
      el.innerHTML = Calendar.frame(state, mini, '<div class="cal__loading">Loading…</div>');
      try {
        const data = await App.getCalendarMonth(year, month, state.force);
        state.force = false;
        if (!el.isConnected || year !== state.year || month !== state.month) return;
        state.data = data;
        draw();
      } catch (e) {
        if (!el.isConnected || App.handleAuthError(e)) return;
        const web = `${App.user.site}/calendar/view.php?view=month`;
        el.innerHTML = Calendar.frame(state, mini, `
          <div class="cal__error">
            <span>Couldn't load the calendar: ${esc(e.message)}</span>
            <button class="btn btn--ghost btn--sm" data-url="${esc(web)}">${Icons.external} Open on ${esc(brandName())}</button>
          </div>`);
      }
    };
    const draw = () => {
      el.innerHTML = Calendar.frame(state, mini, `${mini ? '' : Calendar.legend(state)}${Calendar.grid(state, mini)}${Calendar.day(state, mini)}`);
    };

    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cal]');
      if (!b) return;
      const step = { prev: -1, next: 1 }[b.dataset.cal];
      if (step) {
        const d = new Date(state.year, state.month - 1 + step, 1);
        state.year = d.getFullYear(); state.month = d.getMonth() + 1;
        // Keep today selected in its own month, else the 1st.
        state.selected = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? Calendar.key(now) : Calendar.key(d);
        load();
      } else if (b.dataset.cal === 'today') {
        state.year = now.getFullYear(); state.month = now.getMonth() + 1; state.selected = Calendar.key(now);
        load();
      } else if (b.dataset.cal === 'day') {
        state.selected = b.dataset.day;
        draw();
      }
    });
    load();
  },

  key: (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`,

  frame(state, mini, body) {
    const title = new Date(state.year, state.month - 1, 1).toLocaleString('en-MY', { month: 'long', year: 'numeric' });
    return `
      <div class="cal ${mini ? 'cal--mini' : 'cal--full'}">
        <div class="cal__head">
          <b class="cal__title">${esc(title)}</b>
          <button class="btn btn--ghost btn--sm" data-cal="today">Today</button>
          <button class="btn btn--icon btn--sm" data-cal="prev" title="Previous month">${Icons.back}</button>
          <button class="btn btn--icon btn--sm" data-cal="next" title="Next month">${Icons.chevron}</button>
        </div>
        ${body}
      </div>`;
  },

  grid(state, mini) {
    const { year, month, data } = state;
    const first = new Date(year, month - 1, 1);
    const count = new Date(year, month, 0).getDate();
    const start = data.startDay;
    const lead = (first.getDay() - start + 7) % 7;
    const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 7 + ((start + i) % 7)).toLocaleString('en-MY', { weekday: 'short' }));
    const today = Calendar.key(new Date());
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="cal__cell cal__cell--pad"></div>');
    for (let d = 1; d <= count; d++) {
      const key = `${year}-${month}-${d}`;
      const events = data.days[key] || [];
      const marks = mini
        ? `<span class="cal__dots">${events.slice(0, 3).map((e) => `<i class="cal-ev--${esc(Calendar.type(e))}"></i>`).join('')}</span>`
        : `${events.slice(0, 3).map((e) => `<span class="cal__ev cal-ev--${esc(Calendar.type(e))}">${esc(e.activityname || e.name)}</span>`).join('')}${events.length > 3 ? `<span class="cal__more">+${events.length - 3} more</span>` : ''}`;
      const label = `${d} ${first.toLocaleString('en-MY', { month: 'long' })}, ${events.length ? `${events.length} event${events.length > 1 ? 's' : ''}` : 'no events'}`;
      cells.push(`
        <button class="cal__cell ${key === today ? 'is-today' : ''} ${key === state.selected ? 'is-selected' : ''} ${events.length ? 'has-events' : ''}" data-cal="day" data-day="${key}" aria-label="${esc(label)}">
          <span class="cal__num">${d}</span>${marks}
        </button>`);
    }
    return `<div class="cal__grid">${names.map((n) => `<div class="cal__name">${esc(n)}</div>`).join('')}${cells.join('')}</div>`;
  },

  day(state, mini) {
    const [y, m, d] = state.selected.split('-').map(Number);
    const inMonth = y === state.year && m === state.month;
    const events = (inMonth && state.data.days[state.selected]) || [];
    const title = new Date(y, m - 1, d).toLocaleString('en-MY', { weekday: 'long', day: 'numeric', month: 'long' });
    return `
      <div class="cal__day">
        <div class="cal__day-title">${esc(title)}</div>
        ${events.length
          ? `<div class="cal__list">${events.map((e) => Calendar.event(e)).join('')}</div>`
          : `<div class="cal__none">${mini ? 'Nothing on this day.' : 'Nothing on this day. Pick another day to see its events.'}</div>`}
      </div>`;
  },

  event(e) {
    const type = Calendar.type(e);
    const time = Calendar.time(e);
    const course = e.course?.fullname ? parseCourse(e.course) : null;
    return `
      <button class="cal-item cal-ev--${esc(type)}" ${App.ui.eventTarget(e, e.url || e.viewurl)}>
        <span class="cal-item__time">${esc(time)}</span>
        <span class="cal-item__main">
          <b>${esc(e.activityname || e.name)}</b>
          <small>${course ? `${esc(course.code)} · ` : ''}${esc(CAL_KINDS[type])}</small>
        </span>
      </button>`;
  },

  type(e) {
    if (e.modulename) return ['assign', 'quiz', 'forum', 'lesson'].includes(e.modulename) ? e.modulename : 'activity';
    const t = e.normalisedeventtype || e.eventtype;
    return ['course', 'group', 'user', 'site', 'category'].includes(t) ? t : 'other';
  },

  // The colours used this month, for the full page.
  legend(state) {
    const kinds = new Set(Object.values(state.data.days).flat().map((e) => Calendar.type(e)));
    return kinds.size
      ? `<div class="cal__legend">${Object.keys(CAL_KINDS).filter((k) => kinds.has(k)).map((k) => `<span class="cal-ev--${k}"><i></i>${esc(CAL_KINDS[k])}</span>`).join('')}</div>`
      : '';
  },

  // "All day", "10:00 am", or "10:00 am – 12:00 pm".
  time(e) {
    const start = new Date(e.timestart * 1000);
    const dur = e.timeduration || 0;
    if (start.getHours() === 0 && start.getMinutes() === 0 && dur % 86400 === 0 && dur > 0) return 'All day';
    const fmt = (d) => d.toLocaleString('en-MY', { hour: 'numeric', minute: '2-digit' });
    return dur > 0 && dur < 86400 ? `${fmt(start)} – ${fmt(new Date((e.timestart + dur) * 1000))}` : fmt(start);
  },
};

Views.calendar = {
  title: () => 'Calendar',

  render(root, params) {
    root.innerHTML = `
      <div class="page-head">
        <div>
          <h1>Calendar</h1>
          <p>Course events, due dates and your own events from ${esc(brandName())}. Click a day to see what's on.</p>
        </div>
      </div>
      <div class="card"><div class="card__body" style="padding-top:22px" id="calPage"></div></div>`;
    Calendar.mount($('#calPage', root), { force: params.force });
  },
};
