'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = {
  checking: ['Checking for update…', 'در حال بررسی به‌روزرسانی…'], skip: ['Skip update', 'رد کردن به‌روزرسانی'],
  upToDate: ['Up to date', 'نسخه شما به‌روز است'], updAvail: ['Update available', 'به‌روزرسانی جدید موجود است'],
  download: ['Download', 'دانلود'], continue: ['Continue', 'ادامه'],
  versions: ['Versions', 'نسخه‌ها'], launch: ['Launch', 'اجرا'], downloads: ['Downloads', 'دانلودها'], logs: ['Logs', 'لاگ‌ها'], settings: ['Settings', 'تنظیمات'],
  search: ['Search versions', 'جستجوی نسخه'], installed: ['Installed', 'نصب‌شده'], available: ['Available', 'موجود'], soon: ['Soon', 'به‌زودی'],
  install: ['Install', 'نصب'], installing: ['Installing…', 'در حال نصب…'], remove: ['Remove', 'حذف'], setDefault: ['Make default', 'پیش‌فرض کن'], default: ['Default', 'پیش‌فرض'],
  noInstalled: ['Nothing installed yet.', 'هنوز چیزی نصب نشده.'], none: ['No results.', 'نتیجه‌ای نیست.'], optiSoon: ['OptiFine support is coming soon.', 'پشتیبانی از OptiFine به‌زودی اضافه می‌شود.'],
  noVersion: ['No version installed yet', 'هنوز نسخه‌ای نصب نشده'], noVersionSub: ['Pick a Minecraft version to install.', 'یک نسخه ماینکرفت برای نصب انتخاب کن.'], browse: ['Browse versions', 'مشاهده نسخه‌ها'],
  version: ['Version', 'نسخه'], player: ['Player name', 'نام بازیکن'], play: ['Play', 'بازی'], running: ['Running…', 'در حال اجرا…'], preparing: ['Preparing…', 'در حال آماده‌سازی…'],
  firstNote: ['Game files download the first time you launch a version.', 'فایل‌های بازی در اولین اجرای هر نسخه دانلود می‌شوند.'],
  noDl: ['No downloads. Progress shows up here.', 'دانلودی نیست. پیشرفت اینجا نمایش داده می‌شود.'],
  copy: ['Copy', 'کپی'], export: ['Export', 'خروجی'], clear: ['Clear', 'پاک کردن'], copied: ['Copied', 'کپی شد'],
  appearance: ['Appearance', 'ظاهر'], theme: ['Theme', 'پوسته'], dark: ['Dark', 'تیره'], light: ['Light', 'روشن'], system: ['System', 'سیستم'], language: ['Language', 'زبان'],
  mcFolder: ['Minecraft folder', 'پوشه ماینکرفت'], change: ['Change', 'تغییر'], ram: ['Memory (RAM)', 'حافظه (RAM)'], java: ['Java', 'جاوا'], auto: ['Automatic', 'خودکار'],
  jvm: ['JVM arguments', 'آرگومان‌های JVM'], keepOpen: ['Keep launcher open while playing', 'لانچر هنگام بازی باز بماند'],
  about: ['About', 'درباره'], checkUpd: ['Check for updates', 'بررسی به‌روزرسانی'], dirNote: ['Folder changed. Install versions again.', 'پوشه عوض شد. نسخه‌ها را دوباره نصب کن.'],
  disclaimer: ['Minecraft is a trademark of Mojang AB. Orvane is not an official Minecraft product and is not affiliated with Mojang or Microsoft.', 'Minecraft علامت تجاری Mojang AB است. Orvane محصول رسمی ماینکرفت نیست و وابسته به Mojang یا Microsoft نیست.']
};
let lang = 'fa';
const t = k => (S[k] || [k, k])[lang === 'fa' ? 1 : 0];
const LN = { vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', optifine: 'OptiFine' };
const LV = ['error', 'warn', 'info', 'debug'];
const st = { page: 'launch', tab: 'available', loader: 'vanilla', q: '', cfg: null, ver: null, dl: {}, busy: {}, logs: [], lv: { error: 1, warn: 1, info: 1, debug: 0 }, lq: '', running: false, launching: false, sys: { ram: 8192, version: '' } };
let entered = false;
const api = async (ch, ...a) => { const r = await window.orvane.invoke(ch, ...a); if (!r.ok) throw new Error(r.e); return r.v; };
function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), 3500); }
function applyTheme() {
  const c = st.cfg; lang = c.lang;
  const th = c.theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : c.theme;
  const r = document.documentElement; r.dataset.theme = th; r.lang = lang; r.dir = lang === 'fa' ? 'rtl' : 'ltr';
}
const logo = n => `<svg viewBox="0 0 48 48" width="${n}" height="${n}" aria-hidden="true"><circle cx="24" cy="24" r="19" fill="none" stroke="var(--ac)" stroke-width="7"/><circle cx="36" cy="12" r="4.5" fill="var(--ac)"/></svg>`;
const fmt = l => `[${new Date(l.t).toISOString()}] ${l.level.toUpperCase()} ${l.src}: ${l.msg}`;

/* ---------- boot / splash ---------- */
function splash(msg, btns) { $('#app').innerHTML = `<div class="splash">${logo(88)}<h1>Orvane</h1><p class="mu" id="smsg">${msg}</p><div class="bar"><i class="ind"></i></div><div class="row">${btns}</div></div>`; }
function enter() {
  if (entered) return; entered = true;
  api('versions').then(v => { st.ver = v; render(); }).catch(e => { toast(e.message); st.ver = { vanilla: [], fabric: [], forge: {}, latest: '' }; render(); });
  render();
}
async function boot() {
  st.cfg = await api('cfg:get'); applyTheme(); st.sys = await api('sys'); st.logs = await api('logs');
  splash(t('checking'), `<button class="btn ghost" data-act="go">${t('skip')}</button>`);
  try {
    const u = await Promise.race([api('update'), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 7000))]);
    if (entered) return;
    if (u.newer) splash(`${t('updAvail')}: v${esc(u.latest)}`, `<button class="btn" data-act="open" data-url="${esc(u.url)}">${t('download')}</button><button class="btn ghost" data-act="go">${t('continue')}</button>`);
    else { $('#smsg').textContent = t('upToDate'); setTimeout(enter, 700); }
  } catch (e) { enter(); }
}

/* ---------- pages ---------- */
const NAV = [['versions', '◧'], ['launch', '▶'], ['downloads', '⇩'], ['logs', '☰'], ['settings', '⚙']];
function render() {
  if (!entered) return;
  $('#app').innerHTML = `<div class="shell"><aside>${logo(34)}<b class="brand">Orvane</b>${NAV.map(([k, i]) => `<button class="nav ${st.page === k ? 'on' : ''}" data-act="nav" data-p="${k}"><span>${i}</span>${t(k)}</button>`).join('')}</aside><main id="page">${page()}</main></div>`;
  if (st.page === 'logs') { const l = $('#loglist'); if (l) l.scrollTop = l.scrollHeight; }
}
const page = () => ({ versions: pVersions, launch: pLaunch, downloads: pDownloads, logs: pLogs, settings: pSettings }[st.page])();

function vRow(title, sub, right) { return `<div class="item"><div><b dir="ltr">${esc(title)}</b><div class="mu sm">${esc(sub)}</div></div><div class="row">${right}</div></div>`; }
function vList() {
  const q = st.q.trim().toLowerCase(), ins = st.cfg.installed;
  if (st.tab === 'installed') {
    const r = ins.filter(x => !q || `${x.loader} ${x.mc}`.includes(q));
    return r.length ? r.map(x => vRow(`${LN[x.loader]} ${x.mc}`, x.loaderVersion ? `${x.loader} ${x.loaderVersion}` : 'Vanilla',
      `${st.cfg.defaultId === x.id ? `<span class="tag">${t('default')}</span>` : `<button class="btn sm ghost" data-act="def" data-id="${esc(x.id)}">${t('setDefault')}</button>`}<button class="btn sm ghost" data-act="rm" data-id="${esc(x.id)}">${t('remove')}</button>`)).join('') : `<p class="mu">${t('noInstalled')}</p>`;
  }
  if (st.loader === 'optifine') return `<p class="mu">${t('optiSoon')}</p>`;
  const all = st.ver.vanilla.map(v => v.id);
  let ids = st.loader === 'vanilla' ? all : st.loader === 'fabric' ? all.filter(i => st.ver.fabric.includes(i)) : all.filter(i => st.ver.forge[i]);
  ids = ids.filter(i => !q || i.includes(q));
  return ids.map(id => {
    const k = `${st.loader}-${id}`, has = ins.some(x => x.id === k);
    return vRow(id, st.loader === 'forge' ? `Forge ${st.ver.forge[id]}` : LN[st.loader],
      has ? `<span class="tag ok">✓ ${t('installed')}</span>` : st.busy[k] ? `<span class="mu">${t('installing')}</span>` : `<button class="btn sm" data-act="inst" data-l="${st.loader}" data-v="${esc(id)}">${t('install')}</button>`);
  }).join('') || `<p class="mu">${t('none')}</p>`;
}
function pVersions() {
  if (!st.ver) return `<h1>${t('versions')}</h1><p class="mu">…</p>`;
  return `<h1>${t('versions')}</h1><input id="vq" class="in" placeholder="${t('search')}" value="${esc(st.q)}">
<div class="seg"><button class="${st.tab === 'installed' ? 'on' : ''}" data-act="tab" data-v="installed">${t('installed')} ${st.cfg.installed.length}</button><button class="${st.tab === 'available' ? 'on' : ''}" data-act="tab" data-v="available">${t('available')}</button></div>
${st.tab === 'available' ? `<div class="chips">${Object.keys(LN).map(l => `<button class="chip ${st.loader === l ? 'on' : ''}" data-act="loader" data-v="${l}">${LN[l]}${l === 'optifine' ? ` <small>${t('soon')}</small>` : ''}</button>`).join('')}</div>` : ''}
<div id="vlist">${vList()}</div>`;
}
function launchPct() { const c = st.cfg, id = c.defaultId || (c.installed[0] || {}).id, e = st.dl[id + ':game']; return e && e.total ? Math.min(100, Math.round(e.got / e.total * 100)) : 0; }
function pLaunch() {
  const c = st.cfg, ins = c.installed;
  if (!ins.length) return `<div class="hero">${logo(72)}<h1>${t('noVersion')}</h1><p class="mu">${t('noVersionSub')}</p><button class="btn" data-act="nav" data-p="versions">＋ ${t('browse')}</button></div>`;
  const sel = ins.find(x => x.id === c.defaultId) || ins[0];
  return `<h1>${t('launch')}</h1><div class="card"><label>${t('version')}</label><select class="in" data-set="defaultId">${ins.map(x => `<option value="${esc(x.id)}" ${x.id === sel.id ? 'selected' : ''}>${esc(LN[x.loader] + ' ' + x.mc)}</option>`).join('')}</select>
<label>${t('player')}</label><input class="in" dir="ltr" data-set="player" value="${esc(c.player)}" placeholder="Steve" maxlength="16">
<button class="btn big" data-act="play" data-id="${esc(sel.id)}" ${st.launching || st.running ? 'disabled' : ''}>${st.running ? t('running') : st.launching ? t('preparing') : '▶ ' + t('play')}</button>
<div class="bar ${st.launching ? '' : 'off'}"><i id="lpb" style="width:${launchPct()}%"></i></div><p class="mu sm">${t('firstNote')}</p></div>`;
}
function pDownloads() {
  const es = Object.entries(st.dl);
  return `<h1>${t('downloads')}</h1>` + (es.length ? es.map(([k, e]) => {
    const p = e.total ? Math.min(100, Math.round(e.got / e.total * 100)) : 0, mb = e.total && !k.includes(':game') ? ` · ${(e.got / 1048576).toFixed(1)}/${(e.total / 1048576).toFixed(1)} MB` : '';
    return `<div class="card"><b dir="ltr">${esc(e.label || k)}</b> <span class="mu sm">${p}%${mb}</span><div class="bar"><i style="width:${p}%"></i></div></div>`;
  }).join('') : `<p class="mu">${t('noDl')}</p><button class="btn" data-act="nav" data-p="versions">${t('browse')}</button>`);
}
function lchips() { const n = {}; st.logs.forEach(l => n[l.level] = (n[l.level] || 0) + 1); return LV.map(l => `<button class="chip lv-${l} ${st.lv[l] ? 'on' : ''}" data-act="lv" data-v="${l}">${l} ${n[l] || 0}</button>`).join(''); }
function logHTML() {
  const q = st.lq.toLowerCase();
  return st.logs.filter(l => st.lv[l.level] && (!q || (l.msg + l.src).toLowerCase().includes(q))).slice(-500)
    .map(l => `<div class="ln lv-${l.level}"><span class="mu">${new Date(l.t).toLocaleTimeString('en-GB')}</span><b>${l.level.toUpperCase()}</b><span class="mu">${esc(l.src)}</span> ${esc(l.msg)}</div>`).join('') || `<p class="mu">${t('none')}</p>`;
}
function renderLogs() {
  const l = $('#loglist'); if (!l) return;
  const nb = l.scrollTop + l.clientHeight >= l.scrollHeight - 40;
  $('#lchips').innerHTML = lchips(); l.innerHTML = logHTML(); if (nb) l.scrollTop = l.scrollHeight;
}
const pLogs = () => `<h1>${t('logs')}</h1><div class="row"><input id="lq" class="in grow" placeholder="${t('search')}" value="${esc(st.lq)}"><button class="btn sm ghost" data-act="lcopy">${t('copy')}</button><button class="btn sm ghost" data-act="lexp">${t('export')}</button><button class="btn sm ghost" data-act="lclr">${t('clear')}</button></div><div class="chips" id="lchips">${lchips()}</div><div id="loglist" class="logs">${logHTML()}</div>`;
function pSettings() {
  const c = st.cfg, max = Math.max(2048, Math.floor((st.sys.ram - 1024) / 512) * 512);
  const sel = (k, o) => `<select class="in" data-set="${k}">${o.map(([v, n]) => `<option value="${v}" ${c[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  return `<h1>${t('settings')}</h1>
<div class="card"><h3>${t('appearance')}</h3><label>${t('theme')}</label>${sel('theme', [['dark', t('dark')], ['light', t('light')], ['system', t('system')]])}<label>${t('language')}</label>${sel('lang', [['fa', 'فارسی'], ['en', 'English']])}</div>
<div class="card"><h3>Minecraft</h3><label>${t('player')}</label><input class="in" dir="ltr" data-set="player" value="${esc(c.player)}" maxlength="16">
<label>${t('mcFolder')}</label><div class="row"><input class="in grow" dir="ltr" readonly value="${esc(c.mcDir)}"><button class="btn sm ghost" data-act="pickdir">${t('change')}</button></div>
<label>${t('ram')}: <b id="ramv">${(c.ram / 1024).toFixed(1)} GB</b></label><input type="range" id="ram" min="1024" max="${max}" step="512" value="${Math.min(c.ram, max)}">
<label>${t('java')}</label><div class="row"><input class="in grow" dir="ltr" readonly value="${esc(c.javaPath || t('auto'))}"><button class="btn sm ghost" data-act="pickjava">${t('change')}</button><button class="btn sm ghost" data-act="javaauto">${t('auto')}</button></div>
<label>${t('jvm')}</label><input class="in" dir="ltr" data-set="jvmArgs" value="${esc(c.jvmArgs)}" placeholder="-XX:+UseG1GC">
<label class="chk"><input type="checkbox" data-set="keepOpen" ${c.keepOpen ? 'checked' : ''}> ${t('keepOpen')}</label></div>
<div class="card"><h3>${t('about')}</h3><p class="mu">Orvane v${esc(st.sys.version)}</p><button class="btn sm ghost" data-act="chkupd">${t('checkUpd')}</button><p class="mu sm">${t('disclaimer')}</p></div>`;
}

/* ---------- actions ---------- */
async function install(loader, mc) {
  const id = `${loader}-${mc}`; st.busy[id] = 1; $('#vlist').innerHTML = vList();
  try { await api('install', { loader, mc }); st.cfg = await api('cfg:get'); } catch (e) { toast(e.message); }
  delete st.busy[id]; if (st.page === 'versions') { const v = $('#vlist'); if (v) v.innerHTML = vList(); }
}
async function play(id) {
  st.launching = true; st.dl[id + ':game'] = { label: id, got: 0, total: 1 }; render();
  try { await api('launch', id); } catch (e) { toast(e.message); }
  st.launching = false; render();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, d = b.dataset;
  try {
    if (a === 'go') enter();
    else if (a === 'open') api('open', d.url);
    else if (a === 'nav') { st.page = d.p; render(); }
    else if (a === 'tab') { st.tab = d.v; render(); }
    else if (a === 'loader') { st.loader = d.v; render(); }
    else if (a === 'inst') install(d.l, d.v);
    else if (a === 'def') { st.cfg = await api('cfg:set', { defaultId: d.id }); $('#vlist').innerHTML = vList(); }
    else if (a === 'rm') { st.cfg = await api('uninstall', d.id); render(); }
    else if (a === 'play') play(d.id);
    else if (a === 'lv') { st.lv[d.v] = st.lv[d.v] ? 0 : 1; renderLogs(); }
    else if (a === 'lcopy') { await navigator.clipboard.writeText(st.logs.map(fmt).join('\n')); toast(t('copied')); }
    else if (a === 'lexp') api('logs:export');
    else if (a === 'lclr') { await api('logs:clear'); st.logs = []; renderLogs(); }
    else if (a === 'pickdir') { const p = await api('pickDir'); if (p) { st.cfg = await api('cfg:set', { mcDir: p, installed: [], defaultId: '' }); toast(t('dirNote')); render(); } }
    else if (a === 'pickjava') { const p = await api('pickJava'); if (p) { st.cfg = await api('cfg:set', { javaPath: p }); render(); } }
    else if (a === 'javaauto') { st.cfg = await api('cfg:set', { javaPath: '' }); render(); }
    else if (a === 'chkupd') { const u = await api('update'); if (u.newer) { toast(`${t('updAvail')}: v${u.latest}`); api('open', u.url); } else toast(t('upToDate')); }
  } catch (err) { toast(err.message); }
});
document.addEventListener('change', async e => {
  const el = e.target;
  try {
    if (el.id === 'ram') { st.cfg = await api('cfg:set', { ram: +el.value }); return; }
    const k = el.dataset.set; if (!k) return;
    st.cfg = await api('cfg:set', { [k]: el.type === 'checkbox' ? el.checked : el.value });
    if (k === 'theme' || k === 'lang') { applyTheme(); render(); } else if (k === 'defaultId') render();
  } catch (err) { toast(err.message); }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'ram') $('#ramv').textContent = (el.value / 1024).toFixed(1) + ' GB';
  else if (el.id === 'vq') { st.q = el.value; $('#vlist').innerHTML = vList(); }
  else if (el.id === 'lq') { st.lq = el.value; renderLogs(); }
});
window.orvane.on('log', l => { st.logs.push(l); if (st.logs.length > 5000) st.logs.shift(); if (st.page === 'logs') renderLogs(); });
window.orvane.on('status', s => { st.running = s.running; if (!s.running) st.launching = false; render(); });
window.orvane.on('progress', p => {
  const e = st.dl[p.id] = st.dl[p.id] || {};
  if (p.type !== undefined) { e.label = `${p.id.replace(':game', '')} · ${p.type}`; e.got = p.task; e.total = p.total; }
  else { e.label = p.id; e.got = p.got; e.total = p.total; }
  if (st.page === 'downloads') render();
  else { const b = $('#lpb'); if (b) b.style.width = launchPct() + '%'; }
});
boot().catch(e => { document.body.textContent = e.message; });
