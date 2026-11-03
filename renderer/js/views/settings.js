Views.settings = {
  title: () => 'Settings',

  // Switch the app to the theme so the change is visible, then open it in the editor.
  async openEditorFor(id) {
    try {
      await neko.openEditor(id);
    } catch (e) {
      toast('Could not open the editor', { type: 'error', message: e.message });
    }
  },

  render(root) {
    const u = App.user;
    const profile = Site.current();
    const toggle = (key, title, desc) => `
      <div class="toggle-row">
        <div><b>${esc(title)}</b><span>${esc(desc)}</span></div>
        <label class="switch"><input type="checkbox" data-pref="${key}" ${App.prefs[key] ? 'checked' : ''}><i></i></label>
      </div>`;

    const choice = (key, title, desc, options) => `
      <div class="toggle-row">
        <div><b>${esc(title)}</b><span>${esc(desc)}</span></div>
        <div class="seg" data-layout="${key}">${options.map(([value, label]) => `<button data-value="${value}" class="${App.prefs[key] === value ? 'is-active' : ''}">${label}</button>`).join('')}</div>
      </div>`;

    // One scrolling row, the theme in use first. "Show all" opens the Themes page.
    const row = [Theme.pack, ...Theme.packs.filter((p) => p.id !== Theme.pack.id)];

    const decorations = [
      Theme.cfg.sidebar.mascot ? toggle('mascot', t('mascotName'), 'Show the theme\'s mascot in the sidebar and on course pages') : '',
      Theme.cfg.decorations.watermark ? toggle('watermark', t('watermarkName'), `The big "${Theme.cfg.decorations.watermark}" text behind everything`) : '',
      ...Theme.options.map((o) => `
        <div class="toggle-row">
          <div><b>${esc(o.label || o.id)}</b><span>${esc(o.description || '')}</span></div>
          <label class="switch"><input type="checkbox" data-option="${esc(o.id)}" ${o.value ? 'checked' : ''}><i></i></label>
        </div>`),
    ].join('');

    root.innerHTML = `
      <div class="page-head">
        <div>
          ${t('eyebrowSettings') ? `<div class="page-head__eyebrow">${esc(t('eyebrowSettings'))}</div>` : ''}
          <h1>Settings</h1>
          <p>Make it yours.</p>
        </div>
      </div>

      <div class="card" style="margin-bottom:22px">
        <div class="card__head">
          <h3 class="card__title">${Icons.heart} Theme</h3>
          <div class="toolbar">
            <button class="btn btn--ghost btn--sm" id="allThemes">${Icons.grid} Show all (${Theme.packs.length})</button>
            <button class="btn btn--ghost btn--sm" id="newTheme">${Icons.star} New theme</button>
            <button class="btn btn--ghost btn--sm" id="editTheme">${Icons.settings} ${Theme.pack.locked ? 'Customize' : 'Edit theme'}</button>
            <button class="btn btn--ghost btn--sm" id="exportTheme" title="Save this theme as a .zip to share">${Icons.download} Export</button>
            ${Theme.pack.source === 'user' ? `<button class="btn btn--ghost btn--sm" id="deleteTheme" title="Delete this theme">${Icons.trash} Delete</button>` : ''}
          </div>
        </div>
        <div class="card__body">
          <div class="theme-row" id="themeRow">${row.map((p) => Views.themes.card(p)).join('')}</div>
          <div class="settings-foot">
            <p>Your themes are kept in the themes folder. Import a <b>theme.json</b> or <b>.zip</b> to add a theme someone shared, or Export one to share it.</p>
            <div class="toolbar">
              <button class="btn btn--ghost btn--sm" id="importTheme">${Icons.upload} Import theme</button>
              <button class="btn btn--ghost btn--sm" id="themesFolder">${Icons.folder} Open themes folder</button>
            </div>
          </div>
        </div>
      </div>

      <div class="settings-grid">
        ${decorations ? `
          <div class="card">
            <div class="card__head"><h3 class="card__title">${Icons.star} Theme options</h3></div>
            <div class="card__body">${decorations}</div>
          </div>` : ''}

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.home} Layout</h3></div>
          <div class="card__body">
            ${choice('sidebarSide', 'Sidebar side', 'Which side of the window the menu is on', [['left', 'Left'], ['right', 'Right']])}
            ${choice('sidebarSize', 'Sidebar size', 'Compact shows only icons, so pages get more room', [['full', 'Full'], ['compact', 'Compact']])}
            ${choice('density', 'Spacing', 'Compact fits more on screen', [['comfortable', 'Comfortable'], ['compact', 'Compact']])}
            ${choice('pageWidth', 'Page width', 'Full width uses the whole window on big screens', [['centered', 'Centered'], ['full', 'Full width']])}
          </div>
        </div>

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.folder} Downloads</h3></div>
          <div class="card__body">
            <p style="margin:0 0 14px;color:var(--text-muted);font-size:13px;line-height:1.6">
              Files are saved to <b class="dl-path" id="dlPath">your download folder</b><b>\\&lt;course&gt;\\&lt;section&gt;</b>. Files you already have are skipped.
            </p>
            <div class="toolbar">
              <button class="btn btn--ghost" id="openDl">${Icons.folder} Open downloads folder</button>
              <button class="btn btn--ghost" id="changeDl">${Icons.settings} Change…</button>
              <button class="btn btn--ghost" id="resetDl" hidden>Use default</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.grid} Desktop</h3></div>
          <div class="card__body">
            <div class="toggle-row">
              <div><b>Keep running in the tray</b><span>Closing the window hides NEKO to the system tray. Right-click the tray icon to quit.</span></div>
              <label class="switch"><input type="checkbox" data-desktop="tray" disabled><i></i></label>
            </div>
            <div class="toggle-row">
              <div><b>Open on startup</b><span id="startupDesc">Start NEKO when you sign in to Windows. With the tray on, it starts in the tray.</span></div>
              <label class="switch"><input type="checkbox" data-desktop="startup" disabled><i></i></label>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.user} Account</h3></div>
          <div class="card__body">
            <div class="account">
              <img class="avatar" src="${esc(u.userpicture)}" alt="" data-fallback>
              <div style="flex:1;min-width:0">
                <b>${esc(displayName(u))}</b>
                <div style="font-size:12px;color:var(--text-muted)">${esc(u.username)} · ${esc(u.site)}</div>
              </div>
              <button class="btn btn--ghost" id="logout">${Icons.logout} Sign out</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.heart} About this theme</h3></div>
          <div class="card__body about">
            <div>
              <b style="color:var(--text)">${esc(Theme.pack.name)}</b>${Theme.pack.version ? ` v${esc(Theme.pack.version)}` : ''}
              ${Theme.pack.author ? `· by ${esc(Theme.pack.author)}` : ''}<br>
              ${Theme.pack.description ? `<span style="font-size:12px">${esc(Theme.pack.description)}</span>` : ''}
              ${Theme.cfg.about ? `<div class="about__text" style="margin-top:8px">${linkify(Theme.cfg.about)}</div>` : ''}
              ${Theme.cfg.links.length ? `<div class="about__links">${Theme.cfg.links.map((l) => `<button class="btn btn--ghost btn--sm" data-url="${esc(l.url)}">${Icons.external} ${esc(l.label)}</button>`).join('')}</div>` : ''}
            </div>
            ${Theme.cfg.aboutImage ? `<img src="${esc(Theme.cfg.aboutImage)}" alt="">` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card__head"><h3 class="card__title">${Icons.info} About the app</h3></div>
          <div class="card__body about">
            <div>
              <b style="color:var(--text)">${esc(APP_NAME)}</b> <span id="appVersion"></span><br>
              ${esc(APP_DESCRIPTION)}
              ${profile?.disclaimer ? esc(profile.disclaimer) : ''}
            </div>
            <img class="about__app-icon" src="neko.png" alt="NEKO">
          </div>
          <div class="card__body card__body--split">${Updates.cardHTML()}</div>
        </div>
      </div>`;

    Views.themes.bind($('#themeRow', root));
    Updates.bindCard(root);
    $$('[data-pref]', root).forEach((input) => input.addEventListener('change', () => {
      App.prefs[input.dataset.pref] = input.checked;
      App.savePrefs();
      App.applyTheme();
    }));
    $$('[data-layout] button', root).forEach((b) => b.addEventListener('click', () => {
      const seg = b.parentElement;
      App.prefs[seg.dataset.layout] = b.dataset.value;
      App.savePrefs();
      App.applyLayout();
      $$('button', seg).forEach((x) => x.classList.toggle('is-active', x === b));
    }));
    $$('[data-option]', root).forEach((input) => input.addEventListener('change', () => {
      const pack = Theme.pack.id;
      App.prefs.themeOptions = { ...App.prefs.themeOptions, [pack]: { ...App.prefs.themeOptions[pack], [input.dataset.option]: input.checked } };
      App.savePrefs();
      App.reloadTheme();
    }));
    $('#allThemes', root).addEventListener('click', () => App.navigate('themes'));
    $('#exportTheme', root).addEventListener('click', () => Views.themes.exportTheme(Theme.pack.id));
    $('#deleteTheme', root)?.addEventListener('click', () => Views.themes.remove(Theme.pack.id));
    $('#newTheme', root).addEventListener('click', () => Views.themes.create());
    $('#editTheme', root).addEventListener('click', async () => {
      if (!Theme.pack.locked) return Views.settings.openEditorFor(Theme.pack.id);
      const name = await promptModal({ title: `Customize ${Theme.pack.name}`, label: 'Name for your copy', value: `My ${Theme.pack.name}`, okLabel: 'Make a copy', hint: "Built-in themes can't be changed, so you'll edit a copy." });
      if (name) Views.settings.openEditorFor(await neko.createTheme({ name, from: Theme.pack.id }));
    });
    $('#importTheme', root).addEventListener('click', () => Views.themes.importThemes());
    $('#themesFolder', root).addEventListener('click', () => Views.themes.openFolder());

    // The download folder lives in the main process; show it once it's known.
    const showDl = (info) => {
      if (!info || !root.isConnected) return;
      $('#dlPath', root).textContent = info.folder;
      $('#dlPath', root).title = info.folder;
      $('#resetDl', root).hidden = !info.custom;
      $('#resetDl', root).title = `Save to ${info.default} again`;
    };
    neko.downloadFolder().then(showDl, () => {});
    $('#openDl', root).addEventListener('click', () => neko.openDownloads().catch((e) => toast('Could not open the folder', { type: 'error', message: e.message })));
    $('#changeDl', root).addEventListener('click', async () => {
      try {
        const info = await neko.chooseDownloadFolder();
        if (!info) return;
        showDl(info);
        toast('Download folder changed', { type: 'ok', message: `New files are saved to ${info.folder}` });
      } catch (e) {
        toast('Could not change the folder', { type: 'error', message: e.message });
      }
    });
    $('#resetDl', root).addEventListener('click', async () => {
      const info = await neko.resetDownloadFolder();
      showDl(info);
      toast('Download folder reset', { type: 'ok', message: `New files are saved to ${info.folder}` });
    });
    // Tray and startup live in the main process (they matter before this window exists).
    const showDesktop = (s) => {
      if (!s || !root.isConnected) return;
      $$('[data-desktop]', root).forEach((input) => {
        input.checked = !!s[input.dataset.desktop];
        input.disabled = input.dataset.desktop === 'startup' && !s.startupAvailable;
      });
      if (!s.startupAvailable) $('#startupDesc', root).textContent = 'Only in the installed app (not when running from source).';
    };
    neko.desktopSettings().then(showDesktop, () => {});
    $$('[data-desktop]', root).forEach((input) => input.addEventListener('change', async () => {
      try {
        showDesktop(await neko.setDesktopSetting(input.dataset.desktop, input.checked));
      } catch (e) {
        input.checked = !input.checked;
        toast('Could not change that setting', { type: 'error', message: e.message });
      }
    }));
    $('#logout', root).addEventListener('click', () => App.signOut());
  },
};
