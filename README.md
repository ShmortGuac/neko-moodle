# Kripex

<img src="build/icon.png" width="96" alt="Kripex">

A Windows desktop client for Moodle with an integrated study planner. Based on [NEKO by ShmortGuac](https://github.com/ShmortGuac/neko-moodle), under GPL-3.0-or-later. Requires a Moodle site with mobile web services enabled.

## Studio layout

[Preview the 0.5.0 desktop views](docs/studio/README.md). Studio moves navigation to the top. Choose a date on the dashboard to see classes, tasks and Moodle actions. Switch between course list and grid views or sort by name, progress and recent activity. Choose **Settings → Appearance → Classic** for the original sidebar.

## Study tools

- **Study → Planner** combines personal tasks, weekly classes and Moodle action events. Pin courses here. Drag the four dashboard tiles to reorder them. Calendar coverage follows the Moodle feed (up to 50 actions starting two weeks ago). It may omit exams or older tasks.
- **Ctrl+K** searches course and activity titles, file names and personal notes. Opening search loads uncached course outlines sequentially.
- **Grades** shows available course totals. Percentages and grades with a known maximum have bars. Enter credits and grade points manually on a 4.0 scale to project GPA and CGPA.
- **Focus** starts a 25-minute session from the top bar. Press again to reset. Start the five-minute break when ready. Only completed focus sessions count.
- **Preferences** provides partial Malay localisation, compact mode, wallpaper, tray, startup for installed Windows copies, reminders and optional 15-minute deadline sync. Reminders require the app to stay running. Tasks use the nearest 72, 24 or 1 hour threshold. Classes use 15 minutes.
- **Profiles** remember the site and username only. Switch signs out and requires authentication again. Study data stays in local browser storage per site and Moodle user. It is not encrypted or synced. Downloaded files are shared within the OS account. Enabling offline notes lets anyone using this device read the selected profile's notes from the login screen. Disable before signing out on a shared computer.
- **AI study** needs a local Ollama server on 127.0.0.1 port 11434. Install a local model with `ollama pull llama3.2` or enter another installed model name. Import a text PDF under 25 MB, paste material or insert deadlines. Review the text before Generate. The first 18,000 characters are extracted without OCR. Use local models for private material. AI answers can be inaccurate.

## Run it

```
npm ci
npm test
npm start
```

Pick or type your Moodle site, then **Sign in with browser** (SSO) or use a username and password.
The app gets a Moodle app token the same way the official app does, and stores it encrypted with the OS keychain.

## Features

- **Dashboard**: greeting, due-soon list, stats, latest announcements, recently visited courses
- **Courses**: search and current/past filter
- **Course page**: sections and activities, clickable links, per-file download, **PDFs open inside Kripex** (zoom, search, print; Download still there), **Download all files** (skips files you already have)
- **Reading in the app**: pages and books open inside Kripex; other activities open in a signed-in in-app window
- **Forums**: discussions with threaded replies and attachments; reply or start a discussion from Kripex
- **Announcements**: the latest news from every course in one feed, with an unread badge
- **Assignments**: instructions, due dates, status, grades and feedback; add files (pick or drag in) or online text, save drafts and submit for grading
- **Lessons**: content pages and questions one page at a time, with feedback, time limits and the end-of-lesson summary; Moodle keeps your progress, so a lesson can be finished on the website too
- **Deadlines**: grouped into Overdue / Today / Tomorrow / This week / Later; assignments open in Kripex
- **Settings**: theme picker (one row, plus a Themes page with search), theme options, theme editor, import and export themes, sign out
- **Updates**: checks GitHub Releases when Kripex starts and every few hours (can be turned off), shows **What's new**
  from the release notes, and downloads the update when you choose (the installer runs only when you press Install;
  the portable build is saved next to your downloads)
- Files are saved to `Downloads\Aqil Moodle\<course>\<section>\`; pick another folder in Settings → Downloads

## The three layers

| Layer | Where | What it controls |
|---|---|---|
| **Theme packs** | `themes/<id>/` | Colours, fonts, artwork, decorations, wording |
| **Site profiles** | `sites/<id>.json` | One institution's quirks: quick-pick URLs, SSO button label, course-name and person-name parsing |
| **Core app** | `main.js`, `src/`, `renderer/` | Talking to Moodle, pages, downloads |

Choose **Kripex Light**, **Kripex Dark** or [**Sky Pop**](docs/kripex/sky-pop.png) in Settings → Theme. For older versions, use **Import theme** with [the Sky Pop ZIP](docs/kripex/Sky-Pop.zip), then select **Use it**. Make your own themes in the theme editor, or drop a
theme folder into `themes/`.

### Theme packs

A theme is data only, with no code: `theme.json`, an optional `theme.css`, and an `assets/` folder.
Files are served to the UI from `theme://<id>/...`, which can only read inside that theme's folder.
Themes control colours, fonts, corner radius, backgrounds, the login page layout, the loading screen,
the dashboard banner and its text, course card overlays, mascots and the About text.

Themes are made in the built-in **theme editor** (Settings → New theme / Edit theme): a separate window
with every option as a form field and a live preview of the real pages on sample data. The full format
is in [`themes/README.md`](themes/README.md).

### Site profiles

Optional per-site tweaks (name, logo, quick picks, sign-in label, course-name tidying) in `sites/<id>.json`.
See [`sites/README.md`](sites/README.md). Without a matching profile, Kripex uses plain Moodle names and labels.

## Developing

No build step: edit a file, then press `Ctrl+R` in the app to reload (restart `npm start` for `main.js` / `src/`).

```
main.js            Electron main process: window, IPC handlers
src/moodle.js      Moodle REST client (login/token.php, webservice/rest/server.php)
src/sso.js         SSO login via admin/tool/mobile/launch.php → moodlemobile://token=...
src/session.js     Encrypted token storage
src/downloads.js   File downloads and the PDF viewer's temporary copies
src/updates.js     Update checks and downloads from GitHub Releases
site/              The website (Astro), published to GitHub Pages; see site/README.md
src/packs.js       Loads theme packs and site profiles, serves theme:// files
preload.js         Safe bridge exposed to the UI
renderer/js/       theme.js (theme engine), site.js (profiles), app.js (core), views/ (pages)
```

To add a feature, find the Moodle web service function you need
([list](https://docs.moodle.org/dev/Web_service_API_functions)) and call it from a view:

```js
const grades = await App.call('gradereport_overview_get_course_grades', {});
```

## Notes

- Kripex is unofficial and not affiliated with Moodle HQ or any institution.
- Auto-sync is optional. Search may make one request per enrolled course.

## Releasing

Update checks read the GitHub releases of this repo. Tag releases `vX.Y.Z` (matching `version` in `package.json`)
and attach the files electron-builder makes, with their names unchanged: `Kripex-Setup-X.Y.Z.exe` and
`Kripex-X.Y.Z-portable.exe`. The release text is what **What's new** shows (Markdown). Drafts and pre-releases are
skipped.

## License

Kripex is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE).
You can use, change and share it; if you share a changed version, its source must be available under the same license.

Themes you make are your own: a theme is data (JSON, CSS, images and fonts) that Kripex reads, and you choose how to
license it.
