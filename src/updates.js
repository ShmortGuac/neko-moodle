// Updates from GitHub Releases: checks for a newer NEKO, keeps the release notes for "What's new",
// and downloads the new version when asked. Nothing is installed by itself: the installer only runs
// when the user presses Install, and the portable build is saved for them to start.
//
// State lives in <userData>/updates.json: { auto, lastCheck, seen, limitedUntil } (seen = the version whose notes
// were shown). The last list of releases and its ETag live in <userData>/releases.json.
//
// GitHub allows 60 API calls an hour per internet address (shared by everyone on a school or office network).
// So NEKO asks "has anything changed?" with the ETag (a "no" doesn't count), and while the API is limited it reads
// the newest version from the website's /releases/latest link instead.

const { app, net, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const REPO = 'ShmortGuac/neko-moodle';
const API = `https://api.github.com/repos/${REPO}/releases?per_page=30`;
const PAGE = `https://github.com/${REPO}/releases`;
const DOWNLOAD_PREFIX = `https://github.com/${REPO}/releases/download/`;
const FIRST_CHECK_MS = 15 * 1000;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
const CACHE_MS = 10 * 60 * 1000;
const NOTES_LIMIT = 20000;
const ASSETS = {
  installer: /^NEKO-Setup-.+\.exe$/i,
  portable: /^NEKO-.+-portable\.exe$/i,
};

let cache = null; // { at, releases }
let download = null; // { version, file, kind, received, total, done, error, promise }
let timer = null;

const stateFile = () => path.join(app.getPath('userData'), 'updates.json');
const savedFile = () => path.join(app.getPath('userData'), 'releases.json');

function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    return { auto: s.auto !== false, lastCheck: Number(s.lastCheck) || 0, seen: typeof s.seen === 'string' ? s.seen : null, limitedUntil: Number(s.limitedUntil) || 0 };
  } catch {
    return { auto: true, lastCheck: 0, seen: null, limitedUntil: 0 };
  }
}

// The releases from the last full answer, and its ETag for "has anything changed?".
function readSaved() {
  try {
    const s = JSON.parse(fs.readFileSync(savedFile(), 'utf8'));
    return { etag: typeof s.etag === 'string' ? s.etag : '', releases: Array.isArray(s.releases) ? s.releases : [] };
  } catch {
    return { etag: '', releases: [] };
  }
}

function writeSaved(saved) {
  fs.mkdirSync(path.dirname(savedFile()), { recursive: true });
  fs.writeFileSync(savedFile(), JSON.stringify(saved));
}

function writeState(patch) {
  const next = { ...readState(), ...patch };
  fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
  fs.writeFileSync(stateFile(), JSON.stringify(next, null, 2));
  return next;
}

// "v1.2.3" / "1.2.3-beta.1" → { text, parts, pre }, or null.
function parseVersion(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(tag || '').trim());
  return m ? { text: `${m[1]}.${m[2]}.${m[3]}${m[4] ? `-${m[4]}` : ''}`, parts: [m[1], m[2], m[3]].map(Number), pre: m[4] || '' } : null;
}

// Like semver: numbers first, and a pre-release comes before its release.
function compare(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.parts[i] !== y.parts[i]) return x.parts[i] > y.parts[i] ? 1 : -1;
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre > y.pre ? 1 : -1;
}

// How this copy of NEKO was installed, which decides what Download does.
function installKind() {
  if (process.env.PORTABLE_EXECUTABLE_FILE) return 'portable';
  return app.isPackaged ? 'installer' : 'dev';
}

const HEADERS = () => ({ Accept: 'application/vnd.github+json', 'User-Agent': `NEKO/${app.getVersion()}`, 'X-GitHub-Api-Version': '2022-11-28' });

async function fetchReleases() {
  const saved = readSaved();
  if (Date.now() < readState().limitedUntil) return latestFromWeb(saved.releases);
  let res;
  try {
    const ifNoneMatch = saved.etag && saved.releases.length ? { 'If-None-Match': saved.etag } : {};
    res = await net.fetch(API, { headers: { ...HEADERS(), ...ifNoneMatch }, cache: 'no-store' });
  } catch {
    throw new Error('Couldn\'t reach GitHub. Check your internet connection.');
  }
  if (res.status === 304) return saved.releases;
  if (res.status === 403 || res.status === 429) {
    // Wait until GitHub says the limit resets (or an hour) before using the API again.
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
    const retry = Number(res.headers.get('retry-after')) * 1000;
    writeState({ limitedUntil: reset > Date.now() ? reset : Date.now() + (retry || 60 * 60 * 1000) });
    return latestFromWeb(saved.releases);
  }
  if (!res.ok) throw new Error(`GitHub answered with an error (${res.status}).`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('GitHub sent something unexpected.');
  const releases = list
    .filter((r) => r && !r.draft && !r.prerelease && parseVersion(r.tag_name))
    .map((r) => ({
      version: parseVersion(r.tag_name).text,
      name: String(r.name || r.tag_name),
      notes: String(r.body || '').slice(0, NOTES_LIMIT),
      date: r.published_at || null,
      url: String(r.html_url || '').startsWith(`https://github.com/${REPO}/`) ? r.html_url : PAGE,
      assets: (Array.isArray(r.assets) ? r.assets : [])
        .filter((a) => String(a.browser_download_url || '').startsWith(DOWNLOAD_PREFIX))
        .map((a) => ({ name: String(a.name), size: Number(a.size) || 0, url: a.browser_download_url, digest: typeof a.digest === 'string' ? a.digest : '' })),
    }))
    .sort((a, b) => compare(b.version, a.version));
  writeSaved({ etag: res.headers.get('etag') || '', releases });
  return releases;
}

// Where github.com/<repo>/releases/latest redirects, as the tag ("v0.1.4"), or '' if it doesn't. net.fetch hides the
// address it was redirected to, so this stops at the redirect with net.request instead.
function latestTagFromWeb() {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Couldn\'t reach GitHub. Check your internet connection.'));
    const req = net.request({ url: `${PAGE}/latest`, method: 'HEAD', redirect: 'manual' });
    const timeout = setTimeout(() => { req.abort(); fail(); }, 15000);
    req.setHeader('User-Agent', `NEKO/${app.getVersion()}`);
    req.on('redirect', (status, method, url) => {
      clearTimeout(timeout);
      req.abort();
      resolve(/\/releases\/tag\/([^/?#]+)$/.exec(url)?.[1] || '');
    });
    req.on('response', () => { clearTimeout(timeout); resolve(''); });
    req.on('error', () => { clearTimeout(timeout); fail(); });
    req.end();
  });
}

// While the API is limited: the website's /releases/latest link (not limited) redirects to the newest release's
// page, which gives its version. The files have fixed names, so they can still be downloaded; the notes and the
// checksum come with the next API answer.
async function latestFromWeb(known) {
  const tag = await latestTagFromWeb();
  const version = parseVersion(decodeURIComponent(tag))?.text;
  if (!version) {
    const until = new Date(readState().limitedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    throw new Error(`GitHub is limiting update checks until ${until}. Try again then.`);
  }
  if (known.some((r) => r.version === version)) return known;
  const base = `${DOWNLOAD_PREFIX}${tag}/`;
  const latest = {
    version,
    name: `NEKO ${tag}`,
    notes: '',
    date: null,
    url: `${PAGE}/tag/${tag}`,
    assets: [`NEKO-Setup-${version}.exe`, `NEKO-${version}-portable.exe`].map((name) => ({ name, size: 0, url: base + name, digest: '' })),
  };
  return [latest, ...known].sort((a, b) => compare(b.version, a.version));
}

function pickAsset(release, kind) {
  return kind === 'dev' ? null : release?.assets.find((a) => ASSETS[kind].test(a.name)) || null;
}

function status() {
  const state = readState();
  const current = app.getVersion();
  const releases = cache?.releases || [];
  const newer = releases.filter((r) => compare(r.version, current) > 0);
  const kind = installKind();
  const latest = newer[0] || null;
  return {
    current,
    kind,
    auto: state.auto,
    lastCheck: state.lastCheck,
    checked: !!cache,
    latest,
    newer,
    canDownload: !!pickAsset(latest, kind),
    download: download && { version: download.version, kind: download.kind, received: download.received, total: download.total, done: download.done, error: download.error, file: download.done ? download.file : null },
    page: latest?.url || PAGE,
  };
}

async function check({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return status();
  cache = { at: Date.now(), releases: await fetchReleases() };
  writeState({ lastCheck: Date.now() });
  return status();
}

// Release notes for the versions up to this one, newest first, and which version was last seen
// (so "What's new" can mark what changed since then).
async function whatsNew() {
  try {
    await check();
  } catch (e) {
    if (!cache) throw e;
  }
  const current = app.getVersion();
  return { current, releases: cache.releases.filter((r) => compare(r.version, current) <= 0).slice(0, 10), page: PAGE };
}

// On the first run of a new version: { from } with the version used before (null if it's not known), else null.
// A first-ever run just records the version. Copies from before update checks existed have no record,
// but someone already signed in has used an earlier version.
function justUpdated() {
  const state = readState();
  const current = app.getVersion();
  if (!state.seen) {
    if (fs.existsSync(path.join(app.getPath('userData'), 'session.json'))) return { from: null };
    writeState({ seen: current });
    return null;
  }
  return compare(current, state.seen) > 0 ? { from: state.seen } : null;
}

function markSeen() {
  writeState({ seen: app.getVersion() });
}

function setAuto(on) {
  writeState({ auto: !!on });
  return status();
}

// Checks shortly after start and then every few hours while auto-checks are on.
// `notify(status)` is called once per newer version found. Running from source (npm start, tests) doesn't check by
// itself, so development doesn't use up the network's GitHub allowance; Check now still works there.
function startAuto(notify) {
  if (!app.isPackaged) return;
  let told = null;
  const run = async () => {
    if (!readState().auto) return;
    try {
      const s = await check({ force: true });
      if (s.latest && s.latest.version !== told) {
        told = s.latest.version;
        notify(s);
      }
    } catch {
      // Offline or rate-limited: try again next time.
    }
  };
  clearTimeout(timer);
  timer = setTimeout(function tick() {
    run();
    timer = setTimeout(tick, CHECK_EVERY_MS);
  }, FIRST_CHECK_MS);
}

// Downloads the newest release's file for this kind of install. The installer goes to a temporary folder;
// the portable build goes to Downloads so it can replace the old one. Size and SHA-256 are checked.
function startDownload(onProgress) {
  const s = status();
  if (!s.latest) throw new Error('You already have the newest version.');
  const asset = pickAsset(s.latest, s.kind);
  if (!asset) throw new Error('There\'s no download for this copy of NEKO. Open the release page instead.');
  if (download && download.version === s.latest.version && !download.error) return status();

  const dir = s.kind === 'installer' ? path.join(app.getPath('temp'), 'NEKO-update') : app.getPath('downloads');
  const file = path.join(dir, path.basename(asset.name));
  download = { version: s.latest.version, kind: s.kind, file, received: 0, total: asset.size, done: false, error: null };
  const job = download;
  job.promise = (async () => {
    const part = `${file}.part`;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const res = await net.fetch(asset.url, { headers: { 'User-Agent': `NEKO/${app.getVersion()}` } });
      if (!res.ok || !res.body) throw new Error(`The download failed (${res.status}).`);
      const hash = crypto.createHash('sha256');
      const out = fs.createWriteStream(part);
      let last = 0;
      for await (const chunk of res.body) {
        hash.update(chunk);
        job.received += chunk.length;
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        if (Date.now() - last > 150) {
          last = Date.now();
          onProgress(status());
        }
      }
      await new Promise((resolve, reject) => out.end((err) => (err ? reject(err) : resolve())));
      if (asset.size && job.received !== asset.size) throw new Error('The download was incomplete. Try again.');
      const [algo, want] = asset.digest.split(':');
      if (algo === 'sha256' && want && hash.digest('hex') !== want.toLowerCase()) throw new Error('The downloaded file didn\'t match the release. Try again.');
      fs.rmSync(file, { force: true });
      fs.renameSync(part, file);
      job.done = true;
    } catch (e) {
      fs.rmSync(part, { force: true });
      job.error = e.message || String(e);
    }
    onProgress(status());
  })();
  return status();
}

// Runs the downloaded installer silently and closes NEKO so it can replace the files. /S skips the setup wizard
// (it installs into the folder NEKO is already in) and --force-run opens NEKO again when it's done.
const INSTALL_ARGS = ['/S', '--force-run'];

function install() {
  if (!download?.done || download.kind !== 'installer' || !fs.existsSync(download.file)) throw new Error('Download the update first.');
  spawn(download.file, INSTALL_ARGS, { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  setTimeout(() => app.quit(), 1500);
}

function showDownloaded() {
  if (download?.done) shell.showItemInFolder(download.file);
}

module.exports = { status, check, whatsNew, justUpdated, markSeen, setAuto, startAuto, startDownload, install, showDownloaded, compare, parseVersion, PAGE };
