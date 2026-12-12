const $ = (s) => document.querySelector(s);
const IS_PRIVATE = new URLSearchParams(location.search).get('private') === '1';
const NEWTAB = new URL('newtab.html', location.href).href;
const PART = new URLSearchParams(location.search).get('part') || 'persist:nova';
const THEMES = { mono: ['Mono', '#0b0b0d', '#ededee'], paper: ['Paper', '#e8e9ed', '#15171d'], dusk: ['Dusk', '#0b0e1b', '#e9eeff'], rose: ['Rose', '#130a11', '#ffeef8'], moss: ['Moss', '#08110d', '#eefaf1'] };
const FONTS = { grotesk: "'Space Grotesk',system-ui,sans-serif", michroma: 'Michroma,sans-serif', system: "'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif", mono: "Consolas,'Cascadia Mono',monospace" };
const ENGINES = { duckduckgo: 'https://duckduckgo.com/?q=%s', brave: 'https://search.brave.com/search?q=%s', startpage: 'https://www.startpage.com/do/search?q=%s', ecosia: 'https://www.ecosia.org/search?q=%s', google: 'https://www.google.com/search?q=%s', bing: 'https://www.bing.com/search?q=%s' };
let CFG = { S: {}, P: {}, perms: {}, session: [], stats: { total: 0 }, ver: {} };
let tabs = [], activeId = null, nextId = 1, dragEl = null, totalBlocked = 0;
const closed = [];
const P = () => CFG.P;
const isNewTab = (u) => !u || u.startsWith(NEWTAB);
const getTab = (id) => tabs.find((t) => t.id === id);
const activeTab = () => getTab(activeId);
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const baseDomain = (h) => { const p = h.split('.'); return p.length >= 3 && /^(co|com|org|net|gov|ac|edu)$/.test(p[p.length - 2]) && p[p.length - 1].length === 2 ? p.slice(-3).join('.') : p.slice(-2).join('.'); };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

/* ---------- Appearance ---------- */
function appearanceVars() {
  const p = P();
  const v = { '--blur': p.blur + 'px', '--ga': p.glass, '--r': p.radius + 'px', '--glow': p.glow, '--font-ui': FONTS[p.font] || FONTS.grotesk };
  if (/^#[0-9a-f]{6}$/i.test(p.accent)) v['--accent'] = p.accent;
  if (IS_PRIVATE) { v['--accent'] = '#b79cff'; v['--glow'] = 0.9; }
  return v;
}
function applyAppearance() {
  const p = P(), b = document.body, t = THEMES[p.theme] ? p.theme : 'mono';
  b.dataset.theme = t;
  b.style.removeProperty('--accent');
  Object.entries(appearanceVars()).forEach(([k, v]) => b.style.setProperty(k, v));
  b.classList.toggle('dock-top', p.dockPos === 'top');
  b.classList.toggle('titles-all', p.tabTitles === 'all');
  b.classList.toggle('still', !p.motion);
  b.classList.toggle('private', IS_PRIVATE);
  $('#privTag').hidden = !IS_PRIVATE;
  window.api.setZoom(p.uiSize / 100);
  window.api.setTitleBar(THEMES[t][1], THEMES[t][2]);
}
function engineTpl() {
  const p = P();
  if (p.engine === 'custom' && /^https:\/\/.+%s/.test(p.customEngine)) return p.customEngine;
  return ENGINES[p.engine] || ENGINES.duckduckgo;
}
function newTabUrl() {
  const p = P();
  const cfg = { theme: document.body.dataset.theme, vars: appearanceVars(), clock: p.ntClock, greet: p.ntGreeting, search: p.ntSearch, tiles: p.ntTiles, h24: p.clock24, pins: p.pins, engine: engineTpl(), blocked: totalBlocked, priv: IS_PRIVATE };
  return NEWTAB + '?cfg=' + encodeURIComponent(JSON.stringify(cfg));
}
function refreshNewTabs() { tabs.forEach((t) => { if (isNewTab(t.url)) { try { t.wv.loadURL(newTabUrl()); } catch {} } }); }
function toUrl(input) {
  const s = input.trim();
  if (!s) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return s;
  const hostLike = /^localhost(:\d+)?(\/.*)?$/i.test(s) || /^([\w-]+\.)+[a-z]{2,}(:\d+)?(\/.*)?$/i.test(s);
  if (!/\s/.test(s) && hostLike) return 'https://' + s;
  return engineTpl().replace('%s', encodeURIComponent(s));
}

/* ---------- Tabs ---------- */
let saveT = null;
function saveSession() {
  if (IS_PRIVATE) return;
  clearTimeout(saveT);
  saveT = setTimeout(() => window.api.saveSession(tabs.filter((t) => /^https?:/.test(t.url)).map((t) => t.url)), 800);
}
function buildTabEl(tab) {
  const e = el('div', 'tab');
  e.draggable = true;
  e.append(el('span', 'fav blank'), el('span', 'title'), el('button', 'close', '\u2715'));
  e.addEventListener('click', () => activate(tab.id));
  e.addEventListener('auxclick', (ev) => { if (ev.button === 1) closeTab(tab.id); });
  e.querySelector('.close').addEventListener('click', (ev) => { ev.stopPropagation(); closeTab(tab.id); });
  e.addEventListener('dragstart', (ev) => { dragEl = e; e.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; });
  e.addEventListener('dragend', () => {
    e.classList.remove('dragging'); dragEl = null;
    const order = [...$('#tabs').children];
    tabs.sort((a, b) => order.indexOf(a.el) - order.indexOf(b.el));
  });
  return e;
}
$('#tabs').addEventListener('dragover', (ev) => {
  if (!dragEl) return;
  ev.preventDefault();
  const after = [...$('#tabs').children].filter((c) => c !== dragEl).find((c) => { const r = c.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; });
  $('#tabs').insertBefore(dragEl, after || null);
});
function updateTabEl(tab) {
  const label = isNewTab(tab.url) ? 'New Tab' : tab.title || tab.url;
  tab.el.querySelector('.title').textContent = label;
  tab.el.title = label;
  const fav = tab.el.querySelector('.fav');
  fav.innerHTML = ''; fav.className = 'fav';
  if (tab.loading) fav.classList.add('spin');
  else if (tab.favicon && !isNewTab(tab.url)) {
    const img = document.createElement('img');
    img.src = tab.favicon;
    img.onerror = () => { fav.innerHTML = ''; fav.classList.add('blank'); };
    fav.appendChild(img);
  } else fav.classList.add('blank');
}
function wire(tab) {
  const wv = tab.wv;
  wv.addEventListener('page-title-updated', (e) => { tab.title = e.title; refresh(tab); });
  wv.addEventListener('page-favicon-updated', (e) => { tab.favicon = e.favicons[0] || null; refresh(tab); });
  wv.addEventListener('did-start-loading', () => { tab.loading = true; refresh(tab); });
  wv.addEventListener('did-stop-loading', () => { tab.loading = false; refresh(tab); });
  const onNav = (e) => {
    if (e.isMainFrame === false) return;
    tab.url = e.url;
    if (isNewTab(e.url)) { tab.title = 'New Tab'; tab.favicon = null; }
    refresh(tab); saveSession();
  };
  wv.addEventListener('did-navigate', onNav);
  wv.addEventListener('did-navigate-in-page', onNav);
  wv.addEventListener('dom-ready', () => { try { tab.wcId = wv.getWebContentsId(); } catch {} });
  wv.addEventListener('did-start-navigation', (e) => { if (e.isMainFrame && !e.isInPlace) { tab.blocked = 0; refresh(tab); } });
}
function refresh(tab) { updateTabEl(tab); if (tab.id === activeId) updateToolbar(); }
function createTab(url, focus = true) {
  url = url || newTabUrl();
  const wv = document.createElement('webview');
  wv.className = 'view';
  wv.setAttribute('partition', PART);
  wv.setAttribute('allowpopups', '');
  wv.setAttribute('src', url);
  $('#views').appendChild(wv);
  const tab = { id: nextId++, wv, url, title: '', favicon: null, loading: false, blocked: 0, wcId: null, el: null };
  tab.el = buildTabEl(tab);
  $('#tabs').appendChild(tab.el);
  tabs.push(tab); wire(tab); updateTabEl(tab);
  if (focus) activate(tab.id);
  saveSession();
  return tab;
}
function activate(id) {
  activeId = id;
  tabs.forEach((t) => { t.el.classList.toggle('active', t.id === id); t.wv.classList.toggle('active', t.id === id); });
  const t = activeTab();
  t.el.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  updateToolbar();
  if (isNewTab(t.url)) { try { t.wv.focus(); } catch {} } else { try { t.wv.focus(); } catch {} }
}
function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const tab = tabs[idx];
  if (!isNewTab(tab.url) && !IS_PRIVATE) closed.push(tab.url);
  tab.wv.remove(); tab.el.remove(); tabs.splice(idx, 1);
  if (!tabs.length) createTab(); else if (id === activeId) activate(tabs[Math.min(idx, tabs.length - 1)].id);
  saveSession();
}
function cycle(dir) { const i = tabs.findIndex((t) => t.id === activeId); activate(tabs[(i + dir + tabs.length) % tabs.length].id); }

/* ---------- Dock ---------- */
function updateToolbar() {
  const t = activeTab();
  if (!t) return;
  const nt = isNewTab(t.url);
  $('#addrText').textContent = nt ? 'Search or type…' : hostOf(t.url) || t.url;
  $('#addr').classList.toggle('insecure', /^http:/.test(t.url));
  $('#pageTitle').textContent = nt ? '' : t.title;
  let back = false, fwd = false;
  try { back = t.wv.canGoBack(); fwd = t.wv.canGoForward(); } catch {}
  $('#back').disabled = !back; $('#forward').disabled = !fwd;
  $('#reload').classList.toggle('loading', t.loading);
  $('#shield').classList.toggle('has', t.blocked > 0);
  $('#shieldCount').textContent = t.blocked > 99 ? '99+' : t.blocked;
  $('#popPage').textContent = t.blocked.toLocaleString();
  $('#popAll').textContent = totalBlocked.toLocaleString();
}
function navigate(text) {
  const t = activeTab(), u = toUrl(text);
  if (!t || !u) return;
  try { t.wv.loadURL(u); } catch { t.wv.setAttribute('src', u); }
  t.wv.focus();
}
$('#back').onclick = () => { try { activeTab().wv.goBack(); } catch {} };
$('#forward').onclick = () => { try { activeTab().wv.goForward(); } catch {} };
$('#reload').onclick = () => { const t = activeTab(); try { t.loading ? t.wv.stop() : t.wv.reload(); } catch {} };
$('#newtab').onclick = () => createTab();
window.api.onBlocked(({ counts, total }) => {
  totalBlocked = total;
  for (const id in counts) { const t = tabs.find((x) => x.wcId === Number(id)); if (t) t.blocked += counts[id]; }
  updateToolbar();
});

/* ---------- Overlays + popovers ---------- */
function closeAll() { $('#pop').hidden = true; $('#mpop').hidden = true; $('#palette').hidden = true; $('#sheet').hidden = true; }
function place(popEl, btn, w) {
  const r = btn.getBoundingClientRect();
  popEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  if (document.body.classList.contains('dock-top')) { popEl.style.top = r.bottom + 10 + 'px'; popEl.style.bottom = 'auto'; }
  else { popEl.style.bottom = innerHeight - r.top + 10 + 'px'; popEl.style.top = 'auto'; }
}
document.addEventListener('click', (e) => { if (!e.target.closest('.pop, #shield, #menu')) { $('#pop').hidden = true; $('#mpop').hidden = true; } });
async function setP(patch) { CFG = await window.api.setCfg('P', patch); }
async function setS(patch) { CFG = await window.api.setCfg('S', patch); }

/* Privacy shield */
async function renderShield() {
  const box = $('#opts'); box.innerHTML = '';
  const t = activeTab(), host = t && /^https?:/.test(t.url) ? baseDomain(hostOf(t.url)) : '';
  const rows = [['S', 'blockAds', 'Block ads & trackers'], ['S', 'blockCookies', 'Block 3rd-party cookies'], ['S', 'httpsUpgrade', 'Upgrade to HTTPS']];
  rows.forEach(([sc, k, label]) => {
    const r = el('div', 'opt' + (CFG.S[k] ? ' on' : '')); r.append(el('span', '', label), el('div', 'sw'));
    r.onclick = async () => { await setS({ [k]: !CFG.S[k] }); renderShield(); };
    box.append(r);
  });
  if (host) {
    const allowed = P().allowSites.includes(host);
    const r = el('div', 'opt' + (allowed ? ' on' : '')); r.append(el('span', '', 'Pause on ' + host), el('div', 'sw'));
    r.onclick = async () => { const list = P().allowSites.filter((x) => x !== host); if (!allowed) list.push(host); await setP({ allowSites: list }); renderShield(); try { t.wv.reload(); } catch {} };
    box.append(r);
  }
  const more = el('div', 'mi', 'All privacy settings'); more.onclick = () => openSettings('Privacy'); box.append(more);
  updateToolbar();
}
$('#shield').onclick = (e) => { e.stopPropagation(); const open = !$('#pop').hidden; closeAll(); if (open) return; place($('#pop'), $('#shield'), 268); $('#pop').hidden = false; renderShield(); };

/* Actions (used by menu + command palette) */
function actions() {
  return [
    { t: 'New tab', k: 'Ctrl T', run: () => createTab() },
    { t: 'New private window', k: 'Ctrl Shift N', run: () => window.api.newWindow(true) },
    { t: 'Settings', k: 'Ctrl ,', run: () => openSettings() },
    { t: 'Reload page', k: 'Ctrl R', run: () => $('#reload').click() },
    { t: 'Close tab', k: 'Ctrl W', run: () => closeTab(activeId) },
    { t: 'Reopen closed tab', k: 'Ctrl Shift T', run: () => { if (closed.length) createTab(closed.pop()); } },
    { t: 'Next theme', k: '', run: async () => { const k = Object.keys(THEMES); await setP({ theme: k[(k.indexOf(P().theme) + 1) % k.length] }); applyAppearance(); refreshNewTabs(); } },
    { t: 'Clear browsing data', k: '', run: clearData }
  ];
}
async function clearData() { if (confirm('Clear cookies, site data and cache for all normal windows?')) { await window.api.clearData(); tabs.forEach((t) => { try { t.wv.reload(); } catch {} }); } }
$('#menu').onclick = (e) => {
  e.stopPropagation();
  const open = !$('#mpop').hidden; closeAll(); if (open) return;
  const m = $('#mpop'); m.innerHTML = '';
  actions().filter((a) => ['New private window', 'Settings', 'Next theme', 'Clear browsing data'].includes(a.t)).forEach((a) => { const r = el('div', 'mi'); r.append(el('span', '', a.t), el('small', '', a.k)); r.onclick = () => { m.hidden = true; a.run(); }; m.append(r); });
  place(m, $('#menu'), 230); m.hidden = false;
};

/* Command palette */
let palItems = [], palSel = 0, palBase = '';
function openPalette(prefill) {
  closeAll();
  const t = activeTab();
  palBase = prefill != null ? prefill : t && !isNewTab(t.url) ? t.url : '';
  $('#palette').hidden = false; $('#palIn').value = palBase; $('#palIn').focus(); $('#palIn').select(); renderPal();
}
function renderPal() {
  const raw = $('#palIn').value.trim(), q = raw.toLowerCase(), dirty = raw !== palBase && raw !== '';
  palItems = [];
  if (dirty) palItems.push({ t: (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || toUrl(raw).startsWith('https://' + raw) ? 'Go to ' : 'Search for ') + raw, k: 'Enter', run: () => navigate(raw) });
  tabs.filter((t) => !dirty || (t.title + t.url).toLowerCase().includes(q)).forEach((t) => palItems.push({ t: 'Tab: ' + (isNewTab(t.url) ? 'New Tab' : t.title || t.url), k: 'Switch', run: () => activate(t.id) }));
  P().pins.forEach((p) => { const [n, d] = p.split('|'); if (n && d && (!dirty || n.toLowerCase().includes(q))) palItems.push({ t: 'Open ' + n, k: d, run: () => createTab('https://' + d.trim()) }); });
  actions().filter((a) => !dirty || a.t.toLowerCase().includes(q)).forEach((a) => palItems.push(a));
  palSel = 0; drawPal();
}
function drawPal() {
  const box = $('#palList'); box.innerHTML = '';
  palItems.slice(0, 14).forEach((it, i) => { const r = el('div', 'pi' + (i === palSel ? ' sel' : '')); r.append(el('span', '', it.t), el('small', '', it.k || '')); r.onmousedown = (e) => { e.preventDefault(); runPal(i); }; box.append(r); });
}
function runPal(i) { const it = palItems[i]; $('#palette').hidden = true; if (it) it.run(); }
$('#palIn').addEventListener('input', renderPal);
$('#palIn').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { palSel = Math.min(palSel + 1, Math.min(palItems.length, 14) - 1); drawPal(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { palSel = Math.max(palSel - 1, 0); drawPal(); e.preventDefault(); }
  else if (e.key === 'Enter') { const raw = $('#palIn').value.trim(); if (raw && raw !== palBase && palSel === 0) { $('#palette').hidden = true; navigate(raw); } else runPal(palSel); }
});
$('#palette').addEventListener('mousedown', (e) => { if (e.target === $('#palette')) $('#palette').hidden = true; });
$('#addr').onclick = () => openPalette();

/* ---------- Settings ---------- */
const SECTIONS = ['Appearance', 'New tab', 'General', 'Privacy', 'Security'];
let secNow = 'Appearance';
const APPEAR = new Set(['theme', 'accent', 'blur', 'glass', 'radius', 'glow', 'font', 'uiSize', 'dockPos', 'tabTitles', 'motion']);
const NT = new Set(['ntClock', 'ntGreeting', 'ntSearch', 'ntTiles', 'clock24', 'pins', 'engine', 'customEngine']);
function onPref(k, live) { if (APPEAR.has(k)) { applyAppearance(); if (!live) refreshNewTabs(); } else if (NT.has(k) && !live) refreshNewTabs(); }
function openSettings(sec) { closeAll(); if (sec) secNow = sec; $('#sheet').hidden = false; renderSettings(); }
$('#sclose').onclick = () => { $('#sheet').hidden = true; };
$('#sheet').addEventListener('mousedown', (e) => { if (e.target === $('#sheet')) $('#sheet').hidden = true; });
function row(label, desc, ctl) { const r = el('div', 'row'), l = el('div', 'rl'); l.append(el('b', '', label)); if (desc) l.append(el('small', '', desc)); r.append(l); if (ctl) r.append(ctl); return r; }
const head = (t) => el('div', 'sec-h', t);
function seg(key, opts) {
  const w = el('div', 'seg');
  opts.forEach(([v, l]) => { const b = el('button', P()[key] === v ? 'on' : '', l); b.onclick = async () => { await setP({ [key]: v }); onPref(key); renderSettings(); }; w.append(b); });
  return w;
}
function tog(scope, key, after) {
  const cur = (scope === 'S' ? CFG.S : P())[key], t = el('div', 'sw' + (cur ? ' on' : ''));
  t.onclick = async () => { await (scope === 'S' ? setS : setP)({ [key]: !cur }); onPref(key); if (after) after(); renderSettings(); };
  return t;
}
function range(key, min, max, step, fmt) {
  const w = el('div', 'rng'), i = el('input'), o = el('span', '', fmt(P()[key]));
  i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = P()[key];
  i.oninput = () => { CFG.P[key] = +i.value; o.textContent = fmt(i.value); onPref(key, true); };
  i.onchange = async () => { await setP({ [key]: +i.value }); onPref(key); };
  w.append(i, o); return w;
}
function sel(key, opts) {
  const s = el('select', 'fld');
  opts.forEach(([v, l]) => { const o = el('option', '', l); o.value = v; if (P()[key] === v) o.selected = true; s.append(o); });
  s.onchange = async () => { await setP({ [key]: s.value }); onPref(key); renderSettings(); };
  return s;
}
function txt(key, ph) { const i = el('input', 'fld'); i.type = 'text'; i.placeholder = ph || ''; i.value = P()[key] || ''; i.onchange = async () => { await setP({ [key]: i.value.trim() }); onPref(key); }; return i; }
function area(key, ph) {
  const a = el('textarea', 'fld'); a.placeholder = ph || ''; a.value = (P()[key] || []).join('\n');
  a.onchange = async () => { await setP({ [key]: a.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 60) }); onPref(key); };
  return a;
}
function btn(label, fn, ghost) { const b = el('button', 'btn' + (ghost ? ' ghost' : ''), label); b.onclick = fn; return b; }
function buildSection(name) {
  const f = document.createDocumentFragment(), add = (...n) => n.forEach((x) => f.append(x));
  if (name === 'Appearance') {
    const sw = el('div', 'swatches');
    Object.entries(THEMES).forEach(([k, [label, bg]]) => { const b = el('button', P().theme === k ? 'on' : ''); const i = el('i'); i.style.background = bg; b.append(i, document.createTextNode(label)); b.onclick = async () => { await setP({ theme: k }); onPref('theme'); renderSettings(); }; sw.append(b); });
    const col = el('div', 'rng'), ci = el('input'); ci.type = 'color'; ci.value = /^#[0-9a-f]{6}$/i.test(P().accent) ? P().accent : '#cfd2dc';
    ci.oninput = () => { CFG.P.accent = ci.value; onPref('accent', true); }; ci.onchange = async () => { await setP({ accent: ci.value }); onPref('accent'); };
    col.append(ci, btn('Reset', async () => { await setP({ accent: '' }); onPref('accent'); renderSettings(); }, true));
    add(head('COLOR'), (() => { const r = row('Theme', 'Base colors for the whole browser', sw); r.classList.add('stack'); return r; })(), row('Accent color', 'Highlights, focus rings and the background glow', col),
      row('Background glow', 'Soft color haze behind the page', range('glow', 0, 1, 0.05, (v) => Math.round(v * 100) + '%')),
      head('LIQUID GLASS'), row('Glass opacity', 'How visible the frosted panels are', range('glass', 0.3, 2.2, 0.05, (v) => Math.round(v * 100) + '%')),
      row('Blur strength', 'Frosting behind the dock and menus', range('blur', 0, 40, 1, (v) => v + 'px')),
      row('Corner roundness', 'Page frame and panel corners', range('radius', 4, 34, 1, (v) => v + 'px')),
      head('TYPE & SIZE'), row('Interface font', 'Applies to menus, tabs and settings', seg('font', [['grotesk', 'Grotesk'], ['michroma', 'Wide'], ['system', 'System'], ['mono', 'Mono']])),
      row('Interface size', 'Scales the browser chrome', range('uiSize', 85, 125, 5, (v) => v + '%')),
      head('LAYOUT & MOTION'), row('Dock position', 'Where the floating bar sits', seg('dockPos', [['bottom', 'Bottom'], ['top', 'Top']])),
      row('Tab titles', 'Show a title on every tab, or only the active one', seg('tabTitles', [['active', 'Active only'], ['all', 'All tabs']])),
      row('Animations', 'Turn off for a perfectly still interface', tog('P', 'motion')));
  } else if (name === 'New tab') {
    add(head('WHAT TO SHOW'), row('Clock', '', tog('P', 'ntClock')), row('24-hour clock', '', tog('P', 'clock24')), row('Greeting', '', tog('P', 'ntGreeting')),
      row('Search box', '', tog('P', 'ntSearch')), row('Floating shortcuts', 'The tilted tiles', tog('P', 'ntTiles')),
      head('SHORTCUTS'), row('Your shortcuts', 'One per line, like  Name|site.com', area('pins', 'YouTube|youtube.com')));
  } else if (name === 'General') {
    add(head('SEARCH'), row('Search engine', 'Used by the address bar and new tab', sel('engine', [['duckduckgo', 'DuckDuckGo'], ['brave', 'Brave Search'], ['startpage', 'Startpage'], ['ecosia', 'Ecosia'], ['google', 'Google'], ['bing', 'Bing'], ['custom', 'Custom…']])));
    if (P().engine === 'custom') add(row('Custom search URL', 'Use %s where the search goes, e.g. https://example.com/?q=%s', txt('customEngine', 'https://example.com/?q=%s')));
    add(head('STARTUP'), row('When Nova opens', '', seg('startup', [['newtab', 'New tab'], ['restore', 'Last tabs'], ['home', 'Home page']])));
    if (P().startup === 'home') add(row('Home page', '', txt('home', 'https://')));
  } else if (name === 'Privacy') {
    const st = el('span', 'note', '');
    add(head('PROTECTION'), row('Block ads & trackers', 'Blocks about 80,000 known ad and tracker domains', tog('S', 'blockAds')),
      row('Hide ad boxes', 'Removes leftover empty ad slots on pages', tog('S', 'cosmetic')),
      row('Block 3rd-party cookies', 'Stops embedded sites from following you', tog('S', 'blockCookies')),
      row('Upgrade to HTTPS', 'Switches http:// pages to https:// when possible', tog('S', 'httpsUpgrade')),
      row('Strip tracking links', 'Removes utm_, fbclid and similar from addresses', tog('S', 'stripParams')),
      row('Clear data on exit', 'Wipes cookies and site data when Nova closes', tog('S', 'clearOnExit')),
      head('FILTER LISTS'), row('Filter list URL', 'Hosts-format list. Empty uses StevenBlack Unified', txt('listUrl', 'https://…')),
      row('Update filter list', 'Downloads the newest version now', (() => { const w = el('div', 'rng'); w.append(st, btn('Update', async () => { st.textContent = 'Updating…'; const r = await window.api.updateList(); st.textContent = r.ok ? r.count.toLocaleString() + ' domains' : r.error; }, true)); return w; })()),
      row('Always block these', 'One domain per line', area('customBlock', 'ads.example.com')), row('Never block on these sites', 'One site per line', area('allowSites', 'example.com')),
      head('DATA'), row('Clear browsing data', 'Cookies, site data and cache', btn('Clear now', clearData, true)));
  } else if (name === 'Security') {
    add(head('NETWORK'), row('DNS-over-HTTPS', 'Hides which sites you look up from your internet provider', seg('doh', [['off', 'Off'], ['automatic', 'Automatic'], ['strict', 'Strict']])),
      row('DNS provider', 'Quad9 also blocks known malware domains', sel('dohProvider', [['quad9', 'Quad9'], ['cloudflare', 'Cloudflare'], ['mullvad', 'Mullvad'], ['custom', 'Custom…']])));
    if (P().dohProvider === 'custom') add(row('Custom DoH address', 'Must start with https://', txt('dohCustom', 'https://dns.example/dns-query')));
    const pl = el('div'), perms = CFG.perms || {}, hosts = Object.keys(perms);
    if (!hosts.length) pl.append(el('div', 'note', 'No saved choices yet. Nova asks before any site uses your camera, microphone or notifications.'));
    hosts.forEach((h) => Object.entries(perms[h]).forEach(([k, v]) => { pl.append(row(h, (k === 'media' ? 'Camera & microphone' : 'Notifications') + ': ' + (v ? 'Allowed' : 'Blocked'), btn('Forget', async () => { CFG = await window.api.removePerm(h, k); renderSettings(); }, true))); }));
    const es = el('span', 'note', '');
    add(head('SITE PERMISSIONS'), pl, head('PRIVATE WINDOW'), row('Private window', 'Nothing is saved and everything is wiped when it closes (Ctrl+Shift+N)', btn('Open', () => window.api.newWindow(true), true)),
      head('ENGINE & UPDATES'), row('Browser engine', 'Electron ' + (CFG.ver.electron || '?') + ' · Chromium ' + (CFG.ver.chrome || '?')),
      row('Check for a newer engine', 'Asks GitHub for the latest Electron release', (() => { const w = el('div', 'rng'); w.append(es, btn('Check', async () => { es.textContent = 'Checking…'; const r = await window.api.checkEngine(); es.textContent = !r.ok ? 'Could not check' : r.latest === r.current ? 'Up to date' : 'Newer: ' + r.latest; }, true)); return w; })()),
      el('div', 'note', 'Nova cannot install updates by itself. When a newer engine exists, rebuild Nova with it to get the latest security fixes.'));
  }
  return f;
}
function renderSettings() {
  const nav = $('#snav'), body = $('#sbody'), top = body.scrollTop;
  nav.innerHTML = ''; nav.append(el('h3', '', 'SETTINGS'));
  SECTIONS.forEach((s) => { const b = el('button', s === secNow ? 'on' : '', s); b.onclick = () => { secNow = s; body.scrollTop = 0; renderSettings(); }; nav.append(b); });
  body.innerHTML = ''; body.append(buildSection(secNow)); body.scrollTop = top;
}

/* ---------- Shortcuts ---------- */
function shortcut({ key, ctrl, alt, shift }) {
  const t = activeTab();
  if (key === 'f5') { try { t.wv.reload(); } catch {} return true; }
  if (alt && !ctrl) {
    if (key === 'arrowleft') { try { t.wv.goBack(); } catch {} return true; }
    if (key === 'arrowright') { try { t.wv.goForward(); } catch {} return true; }
    return false;
  }
  if (!ctrl) return false;
  if (/^[1-9]$/.test(key)) { const n = key === '9' ? tabs.length - 1 : Number(key) - 1; if (tabs[n]) activate(tabs[n].id); return true; }
  switch (key) {
    case 't': if (shift) { if (closed.length) createTab(closed.pop()); } else createTab(); return true;
    case 'n': if (shift) { window.api.newWindow(true); return true; } return false;
    case 'w': closeTab(activeId); return true;
    case 'l': case 'k': openPalette(); return true;
    case ',': openSettings(); return true;
    case 'r': try { t.wv.reload(); } catch {} return true;
    case 'tab': cycle(shift ? -1 : 1); return true;
  }
  return false;
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeAll(); return; }
  if (!(e.ctrlKey || e.metaKey || e.altKey || e.key === 'F5')) return;
  if (shortcut({ key: e.key.toLowerCase(), ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, shift: e.shiftKey })) e.preventDefault();
});
window.api.onShortcut(shortcut);
window.api.onOpenUrl((url) => createTab(url));

/* ---------- Start ---------- */
(async () => {
  try { const c = await window.api.getCfg(); if (c) CFG = c; } catch {}
  totalBlocked = CFG.stats.total;
  applyAppearance();
  const p = P();
  if (!IS_PRIVATE && p.startup === 'restore' && CFG.session.length) CFG.session.forEach((u, i) => createTab(u, i === CFG.session.length - 1));
  else if (!IS_PRIVATE && p.startup === 'home' && /^https?:\/\//.test(p.home)) createTab(p.home);
  else createTab();
})();
