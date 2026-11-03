# NEKO

<img src="build/icon.png" width="96" alt="NEKO">

NEKO is a Moodle Client for desktops with supports for themes and customizability.
It talks to Moodle through the same web services the official mobile app uses, so it works with any site that has
mobile app access enabled. Built with Electron.

**Website:** https://shmortguac.github.io/neko-moodle/ · **Download:** [latest release](https://github.com/ShmortGuac/neko-moodle/releases/latest)

## Run it

```
npm install
npm start
```

Pick or type your Moodle site, then **Sign in with browser** (SSO) or use a username and password.
The app gets a Moodle app token the same way the official app does, and stores it encrypted with the OS keychain.

## Features

- **Dashboard**: greeting, due-soon list, calendar, stats, latest announcements, recently visited courses; **Customize** to drag blocks around, make them half or full width, or hide them
- **Courses**: search and current/past filter
- **Course page**: sections and activities, clickable links, per-file download, **PDFs open inside NEKO** (zoom, search, print; Download still there), **Download all files** (skips files you already have)
- **Reading in the app**: pages and books open inside NEKO; other activities open in a signed-in in-app window
- **Forums**: discussions with threaded replies and attachments; reply or start a discussion from NEKO
- **Announcements**: the latest news from every course in one feed, with an unread badge
- **Assignments**: instructions, due dates, status, grades and feedback; add files (pick or drag in) or online text, save drafts and submit for grading
- **Lessons**: content pages and questions one page at a time, with feedback, time limits and the end-of-lesson summary; Moodle keeps your progress, so a lesson can be finished on the website too
- **Attendance** (if your site has the Attendance plugin): your totals and today's sessions; mark yourself present, with the session password if there is one
- **Deadlines**: grouped into Overdue / Today / Tomorrow / This week / Later; assignments open in NEKO
- **Calendar**: month view of course events, due dates and your own events, coloured by kind (assignments, quizzes, forums…); click a day to see what's on
- **Settings**: theme picker (one row, plus a Themes page with search), theme options, theme editor, import and export themes, layout (sidebar left or right, compact sidebar, compact spacing, full-width pages), sign out
- **Desktop**: keep running in the tray when the window is closed, and open on startup (both in Settings, off until switched on)
- **Updates**: checks GitHub Releases when NEKO starts and every few hours (can be turned off), shows **What's new**
  from the release notes, and downloads the update when you choose (the installer runs only when you press Install;
  the portable build is saved next to your downloads)
- Files are saved to `Downloads\NEKO\<course>\<section>\`; pick another folder in Settings → Downloads

## The three layers

| Layer | Where | What it controls |
|---|---|---|
| **Theme packs** | `themes/<id>/` | Colours, fonts, artwork, decorations, wording |
| **Site profiles** | `sites/<id>.json` | One institution's quirks: quick-pick URLs, SSO button label, course-name and person-name parsing |
| **Core app** | `main.js`, `src/`, `renderer/` | Talking to Moodle, pages, downloads |

Built in: **Light**, **Dark**, **Sakura** and **Forest**. Make your own themes in the theme editor, or drop a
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
See [`sites/README.md`](sites/README.md). Without a matching profile, NEKO uses plain Moodle names and labels.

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

- NEKO is unofficial and not affiliated with Moodle HQ or any institution.
- Be gentle with the server: the app only fetches when you open a page or press refresh.

## Releasing

Update checks read the GitHub releases of this repo. Tag releases `vX.Y.Z` (matching `version` in `package.json`)
and attach the files electron-builder makes, with their names unchanged: `NEKO-Setup-X.Y.Z.exe` and
`NEKO-X.Y.Z-portable.exe`. The release text is what **What's new** shows (Markdown). Drafts and pre-releases are
skipped.

## License

NEKO is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE).
You can use, change and share it; if you share a changed version, its source must be available under the same license.

Themes you make are your own: a theme is data (JSON, CSS, images and fonts) that NEKO reads, and you choose how to
license it.
