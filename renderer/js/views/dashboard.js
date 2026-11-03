// Dashboard blocks in their default order. Customize lets the user reorder and hide them (prefs.dashLayout).
const DASH_BLOCKS = [
  { id: 'hero', name: 'Greeting banner' },
  { id: 'due', name: 'Due soon' },
  { id: 'glance', name: 'At a glance' },
  { id: 'news', name: 'Latest announcements' },
  { id: 'recent', name: 'Recently visited' },
];

// Saved layout, cleaned up: unknown ids dropped, blocks added in a later version go at the end.
function dashLayout() {
  const saved = App.prefs.dashLayout || {};
  const ids = DASH_BLOCKS.map((b) => b.id);
  const order = (Array.isArray(saved.order) ? saved.order : []).filter((id, i, a) => ids.includes(id) && a.indexOf(id) === i);
  ids.forEach((id) => { if (!order.includes(id)) order.push(id); });
  const hidden = (Array.isArray(saved.hidden) ? saved.hidden : []).filter((id) => ids.includes(id));
  return { order, hidden };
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
      const { order, hidden } = dashLayout();
      const shown = order.filter((id) => editing || !hidden.includes(id));
      const block = (id) => {
        const i = order.indexOf(id);
        const off = hidden.includes(id);
        const tools = editing ? `
          <div class="dash-tools">
            <span class="dash-tools__name">${esc(DASH_BLOCKS.find((b) => b.id === id).name)}</span>
            <button class="btn btn--icon btn--sm" data-dash-move="${id}" data-dir="-1" title="Move up" ${i === 0 ? 'disabled' : ''}>${Icons.up}</button>
            <button class="btn btn--icon btn--sm" data-dash-move="${id}" data-dir="1" title="Move down" ${i === order.length - 1 ? 'disabled' : ''}>${Icons.down}</button>
            <button class="btn btn--icon btn--sm" data-dash-hide="${id}" title="${off ? 'Show' : 'Hide'}">${off ? Icons.eyeOff : Icons.eye}</button>
          </div>` : '';
        return `<div class="dash-block dash-block--${id} ${editing ? 'is-editing' : ''} ${off ? 'is-off' : ''}" data-block="${id}">${tools}${blocks[id]}</div>`;
      };
      // Due soon and At a glance sit side by side when they're next to each other, like before.
      let html = '';
      for (let i = 0; i < shown.length; i++) {
        const [a, b] = [shown[i], shown[i + 1]];
        const pair = ['due', 'glance'].includes(a) && ['due', 'glance'].includes(b) && !hidden.includes(a) && !hidden.includes(b);
        if (pair) { html += `<div class="dash-grid">${block(a)}${block(b)}</div>`; i++; }
        else html += block(a);
      }
      if (!shown.length) html = emptyHTML('Everything is hidden', 'Use Customize to show some cards again.');

      root.innerHTML = `
        ${editing ? `
          <div class="dash-editbar">
            <div><b>Customize your dashboard</b><span>Move cards up or down, and hide the ones you don't use.</span></div>
            <button class="btn btn--ghost btn--sm" data-dash-reset>Reset</button>
            <button class="btn btn--primary btn--sm" data-dash-done>${Icons.check} Done</button>
          </div>` : ''}
        <div class="dash">${html}</div>
        ${canCustomize && !editing ? `<div class="dash-customize"><button class="btn btn--ghost btn--sm" data-dash-edit>${Icons.grid} Customize dashboard</button></div>` : ''}`;
      fillNews();
    };

    const save = (layout) => { App.prefs.dashLayout = layout; App.savePrefs(); draw(); };
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dash-edit], [data-dash-done], [data-dash-reset], [data-dash-move], [data-dash-hide]');
      if (!btn) return;
      const { order, hidden } = dashLayout();
      if ('dashEdit' in btn.dataset) { editing = true; draw(); }
      else if ('dashDone' in btn.dataset) { editing = false; draw(); }
      else if ('dashReset' in btn.dataset) { delete App.prefs.dashLayout; App.savePrefs(); draw(); }
      else if (btn.dataset.dashMove) {
        const i = order.indexOf(btn.dataset.dashMove);
        const j = i + Number(btn.dataset.dir);
        if (j < 0 || j >= order.length) return;
        [order[i], order[j]] = [order[j], order[i]];
        save({ order, hidden });
      } else if (btn.dataset.dashHide) {
        const id = btn.dataset.dashHide;
        save({ order, hidden: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] });
      }
    });

    draw();
  },
};
