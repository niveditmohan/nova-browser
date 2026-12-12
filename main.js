const { app, BrowserWindow, ipcMain, session, dialog, Menu, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

app.setAppUserModelId('com.nova.browser');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); } });
app.commandLine.appendSwitch('disable-features', 'Translate,MediaRouter,OptimizationHints');
app.commandLine.appendSwitch('disable-background-networking');

const PART = 'persist:nova';
const NEWTAB = pathToFileURL(path.join(__dirname, 'newtab.html')).href;
const wins = new Map(); // host webContents id -> { win, part, priv }

/* ---------- Settings (stored only on this PC) ---------- */
const SD = { blockAds: true, blockCookies: true, httpsUpgrade: true, stripParams: true, clearOnExit: false, cosmetic: true };
const PD = {
  theme: 'mono', accent: '', blur: 24, glass: 1, radius: 20, glow: 0.5, font: 'grotesk', uiSize: 100,
  dockPos: 'bottom', tabTitles: 'active', motion: true,
  ntClock: true, ntGreeting: true, ntSearch: true, ntTiles: true, clock24: false,
  pins: ['YouTube|youtube.com', 'GitHub|github.com', 'Reddit|reddit.com', 'Wikipedia|wikipedia.org', 'Spotify|spotify.com', 'Gmail|mail.google.com'],
  engine: 'duckduckgo', customEngine: '', startup: 'newtab', home: '',
  doh: 'automatic', dohProvider: 'quad9', dohCustom: '', listUrl: '', customBlock: [], allowSites: []
};
let S = { ...SD }, P = { ...PD }, perms = {}, stats = { total: 0 }, sessionTabs = [], dirty = false;
const cfgFile = () => path.join(app.getPath('userData'), 'nova.json');
function sanitize(patch, defs) {
  const out = {};
  for (const k of Object.keys(patch || {})) {
    if (!(k in defs)) continue;
    const v = patch[k], d = defs[k];
    if (Array.isArray(d)) { if (Array.isArray(v) && v.length <= 60 && v.every((x) => typeof x === 'string' && x.length <= 300)) out[k] = v; }
    else if (typeof v === typeof d && !(typeof v === 'string' && v.length > 500) && !(typeof v === 'number' && !isFinite(v))) out[k] = v;
  }
  return out;
}
function load() {
  try {
    const j = JSON.parse(fs.readFileSync(cfgFile(), 'utf8'));
    S = { ...SD, ...sanitize(j.settings, SD) }; P = { ...PD, ...sanitize(j.prefs, PD) };
    perms = j.perms && typeof j.perms === 'object' ? j.perms : {};
    stats.total = (j.stats && j.stats.total) | 0;
    sessionTabs = Array.isArray(j.session) ? j.session.filter((u) => typeof u === 'string' && /^https?:/.test(u)).slice(0, 40) : [];
  } catch {}
}
function save() { try { fs.writeFileSync(cfgFile(), JSON.stringify({ settings: S, prefs: P, perms, stats, session: sessionTabs })); dirty = false; } catch {} }
const snapshot = () => ({ S, P, perms, stats, session: sessionTabs, ver: { electron: process.versions.electron, chrome: process.versions.chrome } });

/* ---------- Ad / tracker filtering ---------- */
let BL = new Set(), CB = new Set();
const listFile = () => path.join(app.getPath('userData'), 'blocklist.txt');
function parseHosts(t) {
  const set = new Set();
  for (let l of t.split('\n')) {
    l = l.split('#')[0].trim(); if (!l) continue;
    const p = l.split(/\s+/);
    const h = (p.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(p[0]) ? p[1] : p.length === 1 ? p[0] : '').toLowerCase();
    if (h.includes('.') && /^[a-z0-9.-]+$/.test(h)) set.add(h);
    if (set.size > 500000) break;
  }
  return set;
}
function loadList() {
  let t = '';
  try { t = fs.readFileSync(listFile(), 'utf8'); } catch { try { t = fs.readFileSync(path.join(__dirname, 'blocklist.txt'), 'utf8'); } catch {} }
  BL = parseHosts(t);
}
const rebuildCB = () => { CB = new Set(P.customBlock.map((x) => x.trim().toLowerCase()).filter(Boolean)); };
function inList(h) {
  while (h) { if (BL.has(h) || CB.has(h)) return true; const i = h.indexOf('.'); if (i < 0) return false; h = h.slice(i + 1); }
  return false;
}
function baseDomain(h) {
  const p = h.split('.');
  if (p.length >= 3 && /^(co|com|org|net|gov|ac|edu)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2) return p.slice(-3).join('.');
  return p.slice(-2).join('.');
}
const TRACK = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_eid|mc_cid|igshid|yclid|_hsenc|_hsmi|vero_id|ref_src|ref_url|wt_mc)$/i;
const isLocal = (h) => h === 'localhost' || h.endsWith('.local') || /^[\d.]+$/.test(h) || h.includes(':');
const COSMETIC = ['ins.adsbygoogle', '.adsbygoogle', '[id^="google_ads_"]', '[id^="div-gpt-ad"]', '[id^="gpt-ad"]', 'iframe[src*="doubleclick.net"]',
  'iframe[src*="googlesyndication.com"]', 'iframe[src*="adservice."]', '[aria-label="Advertisement"]', '[data-ad-slot]', '[data-ad-unit]',
  '.ad-slot', '.ad-banner', '.advertisement', '.ad-container', '.ad-wrapper', '.sponsored-content', '#ad-banner', '#ad-container',
  '#advertisement', '[id^="taboola-"]', '.OUTBRAIN', '.ob-widget'].join(',') + '{display:none!important}';
const upgraded = new Set(), noUpgrade = new Set(), pending = {};
function count(id) { stats.total++; dirty = true; pending[id] = (pending[id] || 0) + 1; }
const topHost = (d) => { try { const t = d.webContents && d.webContents.getURL(); return /^https?:/.test(t) ? new URL(t).hostname : ''; } catch { return ''; } };
const siteAllowed = (d) => { const h = topHost(d); return !!h && P.allowSites.includes(baseDomain(h)); };
function thirdParty(d) {
  const h = topHost(d); if (!h) return false;
  try { return baseDomain(h) !== baseDomain(new URL(d.url).hostname); } catch { return false; }
}

/* ---------- Per-session protections (normal + private windows) ---------- */
const configured = new WeakSet();
function setupSession(ses, persist) {
  if (configured.has(ses)) return; configured.add(ses);
  ses.setUserAgent(app.userAgentFallback.replace(/\sElectron\/\S+/, '').replace(/\sNova\/\S+/i, ''));
  ses.setSpellCheckerEnabled(false);
  const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
  const ask = new Map();
  ses.setPermissionCheckHandler((_wc, perm, origin) => {
    if (perm === 'fullscreen' || perm === 'clipboard-sanitized-write') return true;
    const h = hostOf(origin); const v = (perms[h] || {})[perm === 'notifications' ? 'notifications' : 'media'];
    return (perm === 'media' || perm === 'notifications') && v === true;
  });
  ses.setPermissionRequestHandler(async (wc, perm, cb, details) => {
    if (['fullscreen', 'clipboard-sanitized-write', 'pointerLock'].includes(perm)) return cb(true);
    if (perm === 'media' || perm === 'notifications') {
      const h = hostOf(details.requestingUrl), key = perm === 'media' ? 'media' : 'notifications';
      const saved = (perms[h] || {})[key];
      if (typeof saved === 'boolean') return cb(saved);
      if (ask.has(h + key)) return cb(ask.get(h + key));
      const parent = wc && wc.hostWebContents ? BrowserWindow.fromWebContents(wc.hostWebContents) : null;
      const r = await dialog.showMessageBox(parent || undefined, {
        type: 'question', buttons: ['Allow', 'Block'], defaultId: 1, cancelId: 1,
        message: h + (key === 'media' ? ' wants to use your camera or microphone.' : ' wants to show notifications.'),
        checkboxLabel: persist ? 'Remember for this site' : undefined
      });
      const ok = r.response === 0;
      if (persist && r.checkboxChecked) { perms[h] = { ...(perms[h] || {}), [key]: ok }; save(); } else ask.set(h + key, ok);
      return cb(ok);
    }
    cb(false);
  });
  const wr = ses.webRequest;
  wr.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    let u; try { u = new URL(d.url); } catch { return cb({}); }
    const main = d.resourceType === 'mainFrame';
    if (!main && S.blockAds && inList(u.hostname) && !siteAllowed(d)) { count(d.webContentsId); return cb({ cancel: true }); }
    if (main && d.method === 'GET') {
      if (S.httpsUpgrade && u.protocol === 'http:' && !u.port && !isLocal(u.hostname) && !noUpgrade.has(u.hostname)) { upgraded.add(u.hostname); u.protocol = 'https:'; return cb({ redirectURL: u.href }); }
      if (S.stripParams) {
        let ch = false;
        for (const k of [...u.searchParams.keys()]) if (TRACK.test(k)) { u.searchParams.delete(k); ch = true; }
        if (ch) return cb({ redirectURL: u.href });
      }
    }
    cb({});
  });
  wr.onErrorOccurred((d) => { try { const h = new URL(d.url).hostname; if (d.resourceType === 'mainFrame' && upgraded.has(h) && d.url.startsWith('https:')) noUpgrade.add(h); } catch {} });
  wr.onBeforeSendHeaders((d, cb) => {
    const h = d.requestHeaders; h.DNT = '1'; h['Sec-GPC'] = '1'; delete h['X-Client-Data'];
    if (S.blockCookies && d.resourceType !== 'mainFrame' && thirdParty(d) && !siteAllowed(d)) for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k];
    cb({ requestHeaders: h });
  });
  wr.onHeadersReceived((d, cb) => {
    const h = d.responseHeaders || {};
    if (S.blockCookies && d.resourceType !== 'mainFrame' && thirdParty(d) && !siteAllowed(d)) for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') delete h[k];
    cb({ responseHeaders: h });
  });
}

/* ---------- DNS-over-HTTPS ---------- */
const DOH = { cloudflare: 'https://cloudflare-dns.com/dns-query', quad9: 'https://dns.quad9.net/dns-query', mullvad: 'https://dns.mullvad.net/dns-query' };
function applyDoh() {
  try {
    if (P.doh === 'off') return app.configureHostResolver({ secureDnsMode: 'off' });
    const url = P.dohProvider === 'custom' && /^https:\/\//.test(P.dohCustom) ? P.dohCustom : DOH[P.dohProvider] || DOH.quad9;
    app.configureHostResolver({ secureDnsMode: P.doh === 'strict' ? 'secure' : 'automatic', secureDnsServers: [url] });
  } catch {}
}

/* ---------- Windows ---------- */
function createWindow(priv = false) {
  const part = priv ? 'private-' + Date.now() : PART; // no "persist:" prefix = kept in memory only
  const ses = session.fromPartition(part);
  setupSession(ses, !priv);
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 720, minHeight: 480, backgroundColor: priv ? '#0c0a14' : '#0b0b0d',
    title: priv ? 'Nova (Private)' : 'Nova', icon: path.join(__dirname, 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#0b0b0d', symbolColor: '#ededee', height: 36 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), webviewTag: true, contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  const wc = win.webContents, id = wc.id;
  wins.set(id, { win, part, priv });
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload; delete prefs.preloadURL;
    prefs.nodeIntegration = false; prefs.nodeIntegrationInSubFrames = false; prefs.contextIsolation = true;
    prefs.sandbox = true; prefs.webSecurity = true; prefs.allowRunningInsecureContent = false;
    const src = params.src || '';
    // the page must be attached to this window's own protected session (set by the UI via the partition attribute)
    if (params.partition !== part || !(src.startsWith(NEWTAB) || /^https?:\/\//i.test(src))) e.preventDefault();
  });
  win.loadFile('index.html', { query: { private: priv ? '1' : '0', part } });
  win.on('closed', () => {
    wins.delete(id);
    if (priv) { try { ses.clearStorageData(); ses.clearCache(); } catch {} }
  });
}

app.on('web-contents-created', (_e, contents) => {
  if (contents.getType() !== 'webview') return;
  const host = contents.hostWebContents;
  contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  contents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//i.test(url)) host.send('open-url', url); return { action: 'deny' }; });
  const guard = (e, url) => { if (/^https?:/i.test(url) || url.startsWith(NEWTAB) || url === 'about:blank') return; e.preventDefault(); };
  contents.on('will-navigate', guard);
  contents.on('will-redirect', guard);
  contents.on('dom-ready', () => {
    if (!S.cosmetic) return;
    const u = contents.getURL(); if (!/^https?:/.test(u)) return;
    try { if (P.allowSites.includes(baseDomain(new URL(u).hostname))) return; } catch {}
    contents.insertCSS(COSMETIC).catch(() => {});
  });
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase(), ctrl = input.control || input.meta;
    const handled = (ctrl && (['t', 'w', 'l', 'k', 'r', 'tab', ','].includes(key) || /^[1-9]$/.test(key) || (input.shift && key === 'n'))) ||
      (input.alt && !ctrl && (key === 'arrowleft' || key === 'arrowright')) || key === 'f5';
    if (handled) { event.preventDefault(); host.send('shortcut', { key, ctrl, alt: input.alt, shift: input.shift }); }
  });
});

/* ---------- IPC (only Nova's own windows may call these) ---------- */
const isUi = (e) => wins.has(e.sender.id);
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c);
ipcMain.handle('cfg:get', (e) => (isUi(e) ? snapshot() : null));
ipcMain.handle('cfg:set', (e, scope, patch) => {
  if (!isUi(e)) return null;
  if (scope === 'S') S = { ...S, ...sanitize(patch, SD) };
  else if (scope === 'P') {
    P = { ...P, ...sanitize(patch, PD) };
    if ('doh' in patch || 'dohProvider' in patch || 'dohCustom' in patch) applyDoh();
    if ('customBlock' in patch) rebuildCB();
  }
  save(); return snapshot();
});
ipcMain.handle('perm:remove', (e, h, k) => { if (isUi(e) && perms[h]) { delete perms[h][k]; if (!Object.keys(perms[h]).length) delete perms[h]; save(); } return snapshot(); });
ipcMain.handle('data:clear', async (e) => {
  if (!isUi(e)) return false;
  try { const s = session.fromPartition(PART); await s.clearStorageData(); await s.clearCache(); return true; } catch { return false; }
});
ipcMain.handle('list:update', async (e) => {
  if (!isUi(e)) return { ok: false };
  const url = /^https:\/\//.test(P.listUrl) ? P.listUrl : 'https://raw.githubusercontent.com/StevenBlack/hosts/master/hosts';
  try {
    const r = await net.fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text(); if (t.length > 40e6) throw new Error('List too large');
    const set = parseHosts(t); if (set.size < 100) throw new Error('No domains found in that list');
    fs.writeFileSync(listFile(), [...set].join('\n')); BL = set; return { ok: true, count: set.size };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('engine:check', async (e) => {
  if (!isUi(e)) return { ok: false };
  try {
    const r = await net.fetch('https://api.github.com/repos/electron/electron/releases/latest', { headers: { 'User-Agent': 'Nova' } });
    const j = await r.json();
    return { ok: true, latest: String(j.tag_name || '').replace(/^v/, ''), current: process.versions.electron };
  } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('window:new', (e, priv) => { if (isUi(e)) createWindow(!!priv); });
ipcMain.on('session:save', (e, urls) => {
  if (!isUi(e) || wins.get(e.sender.id).priv || !Array.isArray(urls)) return;
  sessionTabs = urls.filter((u) => typeof u === 'string' && /^https?:/.test(u)).slice(0, 40); dirty = true;
});
ipcMain.on('titlebar', (e, c, sym) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (isUi(e) && w && isHex(c) && isHex(sym)) w.setTitleBarOverlay({ color: c, symbolColor: sym, height: 36 });
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  load(); loadList(); rebuildCB(); applyDoh(); createWindow(false);
  setInterval(() => {
    const ids = Object.keys(pending);
    if (ids.length) {
      for (const { win } of wins.values()) if (!win.isDestroyed()) win.webContents.send('blocked', { counts: { ...pending }, total: stats.total });
      ids.forEach((k) => delete pending[k]);
    }
    if (dirty) save();
  }, 600);
});

app.on('window-all-closed', async () => {
  if (S.clearOnExit) { try { const s = session.fromPartition(PART); await s.clearStorageData(); await s.clearCache(); } catch {} }
  save(); app.quit();
});
