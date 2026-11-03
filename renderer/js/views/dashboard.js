// Dashboard blocks in their default order and width. Customize lets the user drag them around, make them
// half or full width, and hide them (prefs.dashLayout).
const DASH_BLOCKS = [
  { id: 'hero', name: 'Greeting banner', size: 'full' },
  { id: 'due', name: 'Due soon', size: 'half' },
  { id: 'calendar', name: 'Calendar', size: 'half' },
  { id: 'glance', name: 'At a glance', size: 'half' },
  { id: 'news', name: 'Latest announcements', size: 'half' },
  { id: 'recent', name: 'Recently visited', size: 'full' },
];

// Saved layout, cleaned up: unknown ids dropped, blocks added in a later version go at the end.
function dashLayout() {
  const saved = App.prefs.dashLayout || {};
  const ids = DASH_BLOCKS.map((b) => b.id);
  const order = (Array.isArray(saved.order) ? saved.order : []).filter((id, i, a) => ids.includes(id) && a.indexOf(id) === i);
  ids.forEach((id) => { if (!order.includes(id)) order.push(id); });
  const hidden = (Array.isArray(saved.hidden) ? saved.hidden : []).filter((id) => ids.includes(id));
  const size = {};
  DASH_BLOCKS.forEach((b) => { size[b.id] = ['half', 'full'].includes(saved.size?.[b.id]) ? saved.size[b.id] : b.size; });
  return { order, hidden, size };
}

// Columns each block takes in the 2-column grid. A half block with no half block next to it fills the row,
// so there are never holes.
function dashSpans(ids, size) {
  const spans = {};
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    if (size[id] === 'half' && size[ids[i + 1]] === 'half') {
      spans[id] = 1;
      spans[ids[++i]] = 1;
    } else {
      spans[id] = 2;
    }
  }
  return spans;
}

Views.dashboard = {
  title: () => 'Dashboard',

  async render(root, params, ctx) {
    root.innerHTML = loadingHTML();
    const [courses, events] = await Promise.all([App.getCourses(params.force), App.getEvents(params.force)]);
    if (!ctx.isCurrent()) return;
    App.updateBadge(events);

    const now = Date.now() / 1000;
    const overdue = events.filter((e) => e.timesort < now);
    const week = events.filter((e) => e.timesort >= now && e.timesort - now < 7 * 86400);
    const withProgress = courses.filter((c) => c.progress !== null && c.progress !== undefined);
    const avgProgress = withProgress.length
      ? Math.round(withProgress.reduce((s, c) => s + c.progress, 0) / withProgress.length)
      : null;

    // Values a theme can use in hero templates, e.g. "Hello, {name}!" or "There is {overdue} overdue".
    const hour = new Date().getHours();
    const part = hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening';
    const today = startOfDay().getTime() / 1000;
    const vars = {
      name: givenName(App.user),
      fullname: displayName(App.user),
      greeting: t(`greet${part}`),
      eyebrow: t(`eyebrow${part}`),
      courses: courses.length,
      due_week: week.length,
      due_today: events.filter((e) => e.timesort >= now && e.timesort < today + 86400).length,
      overdue: overdue.length,
      and_overdue: overdue.length ? ` and ${overdue.length} overdue` : '',
      site: brandName(),
    };
    const hero = Theme.cfg.hero;
    const subtitle = typeof hero.subtitle === 'string'
      ? hero.subtitle
      : hero.subtitle[week.length ? 'due' : overdue.length ? 'overdueOnly' : 'clear'];
    const eyebrow = fill(hero.eyebrow, vars);
    const stripes = hero.stripes && Theme.cfg.decorations.stripes;
    const textWidth = hero.textWidth ?? (hero.elements.length ? 54 : 100);
    const soon = events.slice(0, 6);

    const blocks = {
      hero: `
        <section class="hero ${stripes ? 'hero--stripes' : ''}">
          ${hero.overlay ? '<div class="hero__overlay"></div>' : ''}
          ${elementsHTML(hero.elements, vars)}
          <div class="hero__text" style="max-width:${esc(cssLen(textWidth))}">
            ${eyebrow ? `<div class="hero__eyebrow">${esc(eyebrow)}</div>` : ''}
            <h1>${esc(fill(hero.title, vars))}</h1>
            <p>${esc(fill(subtitle, vars))}</p>
            <div class="hero__actions">
              <button class="btn btn--light" data-nav="deadlines">${Icons.clock} View deadlines</button>
              <button class="btn btn--ghost" data-nav="courses">${Icons.book} My courses</button>
            </div>
          </div>
        </section>`,
      due: `
        <div class="card">
          <div class="card__head">
            <h3 class="card__title">${Icons.clock} Due soon</h3>
            <button class="btn btn--ghost btn--sm" data-nav="deadlines">See all</button>
          </div>
          <div class="card__body">
            ${soon.length
              ? `<div class="deadline-list">${soon.map(App.ui.deadline).join('')}</div>`
              : emptyHTML(t('allCaughtUp'), t('allCaughtUpText'))}
          </div>
        </div>`,
      calendar: `
        <div class="card">
          <div class="card__head">
            <h3 class="card__title">${Icons.calendar} Calendar</h3>
            <button class="btn btn--ghost btn--sm" data-nav="calendar">Open calendar</button>
          </div>
          <div class="card__body" id="dashCal"></div>
        </div>`,
      glance: `
        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.star} At a glance</h3></div>
          <div class="card__body">
            <div class="stats">
              <div class="stat stat--pink"><div class="stat__num">${courses.length}</div><div class="stat__label">Courses</div></div>
              <div class="stat stat--accent"><div class="stat__num">${week.length}</div><div class="stat__label">Due in 7 days</div></div>
              <div class="stat stat--danger"><div class="stat__num">${overdue.length}</div><div class="stat__label">Overdue</div></div>
              <div class="stat stat--purple"><div class="stat__num">${avgProgress === null ? '–' : `${avgProgress}%`}</div><div class="stat__label">Avg. progress</div></div>
            </div>
          </div>
        </div>`,
      news: `
        <div class="card dash-news">
          <div class="card__head">
            <h3 class="card__title">${Icons.megaphone} Latest announcements</h3>
            <button class="btn btn--ghost btn--sm" data-nav="announcements">See all</button>
          </div>
          <div class="card__body" id="dashNews">${loadingHTML('forum')}</div>
        </div>`,
      recent: `
        <div class="section-title">
          <h2>${Icons.book} Recently visited</h2>
          <button class="btn btn--ghost btn--sm" data-nav="courses">All courses</button>
        </div>
        ${courses.length
          ? `<div class="course-grid">${courses.slice(0, 8).map(App.ui.courseCard).join('')}</div>`
          : emptyHTML('No courses yet', 'Once you are enrolled, your courses show up here.')}`,
    };

    // Announcements load after the rest so they never hold up the dashboard.
    const news = App.getAnnouncements();
    news.then((list) => { if (ctx.isCurrent()) App.updateNewsBadge(list); }).catch(() => {});
    const fillNews = () => news.then((list) => {
      const box = $('#dashNews', root);
      if (!ctx.isCurrent() || !box) return;
      box.innerHTML = list.length
        ? `<div class="discussion-list">${list.slice(0, 3).map((d) => App.ui.discussion(d, { showCourse: true, from: 'announcements' })).join('')}</div>`
        : emptyHTML(t('noAnnouncements'), t('noAnnouncementsText'));
    }).catch((e) => {
      if (ctx.isCurrent() && !App.handleAuthError(e)) $('[data-block="news"]', root)?.remove();
    });

    // The theme editor's preview shares this view but has no saved prefs to change.
    const canCustomize = typeof Editor === 'undefined';
    let editing = false;

    const draw = () => {
      const { order, hidden, size } = dashLayout();
      const shown = order.filter((id) => editing || !hidden.includes(id));
      const spans = dashSpans(shown, size);
      const block = (id) => {
        const i = order.indexOf(id);
        const off = hidden.includes(id);
        const half = size[id] === 'half';
        const tools = editing ? `
          <div class="dash-tools">
            <span class="dash-tools__grip" title="Drag to move">${Icons.grip}</span>
            <span class="dash-tools__name">${esc(DASH_BLOCKS.find((b) => b.id === id).name)}</span>
            <button class="btn btn--icon btn--sm" data-dash-move="${id}" data-dir="-1" title="Move earlier" ${i === 0 ? 'disabled' : ''}>${Icons.up}</button>
            <button class="btn btn--icon btn--sm" data-dash-move="${id}" data-dir="1" title="Move later" ${i === order.length - 1 ? 'disabled' : ''}>${Icons.down}</button>
            <button class="btn btn--icon btn--sm" data-dash-size="${id}" title="${half ? 'Make full width' : 'Make half width'}">${half ? Icons.widen : Icons.narrow}</button>
            <button class="btn btn--icon btn--sm" data-dash-hide="${id}" title="${off ? 'Show' : 'Hide'}">${off ? Icons.eyeOff : Icons.eye}</button>
          </div>` : '';
        const cls = ['dash-block', `dash-block--${id}`, spans[id] === 2 && 'dash-block--wide', editing && 'is-editing', off && 'is-off'].filter(Boolean).join(' ');
        return `<div class="${cls}" data-block="${id}" ${editing ? 'draggable="true"' : ''}>${tools}${blocks[id]}</div>`;
      };
      const html = shown.length
        ? shown.map(block).join('')
        : `<div class="dash-block dash-block--wide">${emptyHTML('Everything is hidden', 'Use Customize to show some cards again.')}</div>`;

      root.innerHTML = `
        ${editing ? `
          <div class="dash-editbar">
            <div><b>Customize your dashboard</b><span>Drag cards to move them, make them half or full width, and hide the ones you don't use.</span></div>
            <button class="btn btn--ghost btn--sm" data-dash-reset>Reset</button>
            <button class="btn btn--primary btn--sm" data-dash-done>${Icons.check} Done</button>
          </div>` : ''}
        <div class="dash">${html}</div>
        ${canCustomize && !editing ? `<div class="dash-customize"><button class="btn btn--ghost btn--sm" data-dash-edit>${Icons.grid} Customize dashboard</button></div>` : ''}`;
      fillNews();
      const cal = $('#dashCal', root);
      if (cal) Calendar.mount(cal, { mini: true, force: params.force });
    };

    const save = (layout) => { App.prefs.dashLayout = layout; App.savePrefs(); draw(); };
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dash-edit], [data-dash-done], [data-dash-reset], [data-dash-move], [data-dash-size], [data-dash-hide]');
      if (!btn) return;
      const { order, hidden, size } = dashLayout();
      if ('dashEdit' in btn.dataset) { editing = true; draw(); }
      else if ('dashDone' in btn.dataset) { editing = false; draw(); }
      else if ('dashReset' in btn.dataset) { delete App.prefs.dashLayout; App.savePrefs(); draw(); }
      else if (btn.dataset.dashMove) {
        const i = order.indexOf(btn.dataset.dashMove);
        const j = i + Number(btn.dataset.dir);
        if (j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        save({ order, hidden, size });
      } else if (btn.dataset.dashSize) {
        const id = btn.dataset.dashSize;
        save({ order, hidden, size: { ...size, [id]: size[id] === 'half' ? 'full' : 'half' } });
      } else if (btn.dataset.dashHide) {
        const id = btn.dataset.dashHide;
        save({ order, hidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id], size });
      }
    });

    // Drag and drop while customizing. A line shows where the card will go: beside a card that shares its row,
    // above or below one that fills the row.
    let dragged = null;
    const clearDrop = () => $$('[data-drop]', root).forEach((b) => b.removeAttribute('data-drop'));
    const dropSide = (target, e) => {
      const r = target.getBoundingClientRect();
      if (!target.classList.contains('dash-block--wide')) return e.clientX < r.left + r.width / 2 ? 'left' : 'right';
      return e.clientY < r.top + r.height / 2 ? 'top' : 'bottom';
    };
    const dropTarget = (e) => {
      const target = e.target.closest?.('.dash-block[data-block]');
      return dragged && target && target.dataset.block !== dragged ? target : null;
    };
    root.addEventListener('dragstart', (e) => {
      const b = e.target.closest?.('.dash-block[draggable="true"]');
      if (!b) return;
      dragged = b.dataset.block;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragged);
      b.classList.add('is-dragging');
    });
    root.addEventListener('dragover', (e) => {
      const target = dropTarget(e);
      if (!target) { clearDrop(); return; }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const side = dropSide(target, e);
      if (target.dataset.drop !== side) { clearDrop(); target.dataset.drop = side; }
    });
    root.addEventListener('drop', (e) => {
      const target = dropTarget(e);
      if (!target) return;
      e.preventDefault();
      const { order, hidden, size } = dashLayout();
      const side = dropSide(target, e);
      const rest = order.filter((id) => id !== dragged);
      rest.splice(rest.indexOf(target.dataset.block) + (side === 'right' || side === 'bottom' ? 1 : 0), 0, dragged);
      dragged = null;
      save({ order: rest, hidden, size });
    });
    root.addEventListener('dragend', () => {
      dragged = null;
      clearDrop();
      $$('.is-dragging', root).forEach((b) => b.classList.remove('is-dragging'));
    });

    draw();
  },
};
