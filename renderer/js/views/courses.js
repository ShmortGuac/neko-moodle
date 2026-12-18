Views.courses = {
  title: () => 'Courses',

  async render(root, params, ctx) {
    root.innerHTML = loadingHTML();
    const courses = await App.getCourses(params.force);
    if (!ctx.isCurrent()) return;

    root.innerHTML = `
      <div class="page-head">
        <div>
          ${t('eyebrowCourses') ? `<div class="page-head__eyebrow">${esc(t('eyebrowCourses'))}</div>` : ''}
          <h1>My courses</h1>
          <p>${courses.length} enrolled</p>
        </div>
        <div class="toolbar">
          <div class="search">${Icons.search}<input class="input" id="q" placeholder="Search courses…" spellcheck="false"></div>
          <div class="seg" id="seg">
            <button data-f="current">Current</button>
            <button data-f="all">All</button>
            <button data-f="past">Past</button>
          </div>
        </div>
      </div>
      ${
        window.Studio && !App.prefs.classic
          ? `<div class="catalog">
        <b id="results"></b><select aria-label="Sort courses" id="courseSort">
          <option value="recent">Recently visited</option><option value="name">A – Z</option>
          <option value="progress">Highest progress</option></select>
        <div class="seg"><button data-mode="list">List</button><button data-mode="grid">Grid</button></div>
      </div>`
          : ''
      }
      <div class="course-grid" id="grid"></div>`;

    const now = Date.now() / 1000;
    const isPast = (c) => c.enddate && c.enddate < now;
    let query = '';

    const draw = () => {
      const filter = App.prefs.courseFilter;
      const q = query.toLowerCase();
      const list = courses
        .filter((c) => filter === 'all' || (filter === 'past' ? isPast(c) : !isPast(c)))
        .filter((c) => !q || `${c.fullname} ${c.shortname}`.toLowerCase().includes(q));
      $$('#seg button', root).forEach((b) => b.classList.toggle('is-active', b.dataset.f === filter));
      const sort = $('#courseSort', root);
      if (sort) {
        if (sort.value === 'name') list.sort((a, b) => a.fullname.localeCompare(b.fullname));
        if (sort.value === 'progress') list.sort((a, b) => (b.progress ?? -1) - (a.progress ?? -1));
        $('#results', root).textContent = list.length + ' / ' + courses.length;
        const mode = App.prefs.catalogMode || 'list';
        $('#grid', root).classList.toggle('shelf', mode === 'list');
        $$('[data-mode]', root).forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
      }
      $('#grid', root).innerHTML = list.length
        ? list.map(App.ui.courseCard).join('')
        : `<div style="grid-column:1/-1">${emptyHTML(t('noCourses'), q ? 'Try a different search.' : 'Try the "All" filter.')}</div>`;
    };

    const sort = $('#courseSort', root);
    if (sort) {
      sort.value = App.prefs.catalogOrder || 'recent';
      sort.onchange = () => {
        App.prefs.catalogOrder = sort.value;
        App.savePrefs();
        draw();
      };
      $$('[data-mode]', root).forEach(
        (b) =>
          (b.onclick = () => {
            App.prefs.catalogMode = b.dataset.mode;
            App.savePrefs();
            draw();
          }),
      );
    }
    $('#q', root).addEventListener('input', (e) => {
      query = e.target.value.trim();
      draw();
    });
    $$('#seg button', root).forEach((b) =>
      b.addEventListener('click', () => {
        App.prefs.courseFilter = b.dataset.f;
        App.savePrefs();
        draw();
      }),
    );
    draw();
  },
};
