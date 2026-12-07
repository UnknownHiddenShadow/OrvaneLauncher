const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const { Client, Authenticator } = require('minecraft-launcher-core');

const REPO = 'UnknownHiddenShadow/OrvaneLauncher'; // <- change to your GitHub repo for update checks
const UA = { 'User-Agent': 'Orvane-Launcher' };
const DEF = { lang: 'fa', theme: 'dark', mcDir: '', ram: 2048, javaPath: '', jvmArgs: '', player: '', installed: [], defaultId: '', keepOpen: true };
let win, cfgPath, cfg, running = null, vcache = null;
const logs = [];

const send = (c, d) => { if (win && !win.isDestroyed()) win.webContents.send(c, d); };
function log(level, src, msg) {
  const e = { t: Date.now(), level, src, msg: String(msg) };
  logs.push(e); if (logs.length > 5000) logs.shift(); send('log', e);
}
function load() {
  cfgPath = path.join(app.getPath('userData'), 'config.json');
  try { cfg = { ...DEF, ...JSON.parse(fs.readFileSync(cfgPath, 'utf8')) }; } catch { cfg = { ...DEF }; }
  if (!cfg.mcDir) cfg.mcDir = path.join(app.getPath('appData'), '.minecraft');
}
function save() {
  try { fs.mkdirSync(path.dirname(cfgPath), { recursive: true }); fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2)); }
  catch (e) { log('error', 'Launcher', 'Config save failed: ' + e.message); }
}
async function jget(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
  return r.json();
}
async function download(url, dest, id) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const total = +r.headers.get('content-length') || 0; let got = 0;
  const ws = fs.createWriteStream(dest), rd = r.body.getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) break; ws.write(value); got += value.length; send('progress', { id, got, total }); }
  await new Promise((res, rej) => { ws.on('error', rej); ws.end(res); });
  send('progress', { id, got: total || got, total: total || got });
}

/* ---------- versions ---------- */
async function listVersions() {
  if (vcache) return vcache;
  const man = await jget('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
  const rel = man.versions.filter(v => v.type === 'release'); // no snapshot / beta / alpha
  const ids = new Set(rel.map(v => v.id));
  const out = { latest: man.latest.release, vanilla: rel.map(v => ({ id: v.id, url: v.url })), fabric: [], forge: {} };
  try { out.fabric = (await jget('https://meta.fabricmc.net/v2/versions/game')).map(x => x.version).filter(v => ids.has(v)); }
  catch (e) { log('warn', 'Versions', 'Fabric list: ' + e.message); }
  try {
    const p = await jget('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json');
    for (const [k, v] of Object.entries(p.promos)) {
      const i = k.lastIndexOf('-'), mc = k.slice(0, i), kind = k.slice(i + 1);
      if (!ids.has(mc)) continue;
      if (kind === 'recommended' || !out.forge[mc]) out.forge[mc] = v;
    }
  } catch (e) { log('warn', 'Versions', 'Forge list: ' + e.message); }
  log('info', 'Launcher', `Version manifest: ${rel.length} releases (latest ${out.latest})`);
  return (vcache = out);
}
async function install({ loader, mc }) {
  const V = await listVersions();
  const v = V.vanilla.find(x => x.id === mc);
  if (!v) throw new Error('Unknown version ' + mc);
  const vj = await jget(v.url);
  const rec = { id: `${loader}-${mc}`, loader, mc, javaMajor: (vj.javaVersion && vj.javaVersion.majorVersion) || 8 };
  if (loader === 'fabric') {
    const lv = await jget('https://meta.fabricmc.net/v2/versions/loader');
    const l = (lv.find(x => x.stable) || lv[0]).version, cid = `fabric-loader-${l}-${mc}`;
    const prof = await jget(`https://meta.fabricmc.net/v2/versions/loader/${mc}/${l}/profile/json`);
    const d = path.join(cfg.mcDir, 'versions', cid);
    fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, cid + '.json'), JSON.stringify(prof));
    rec.custom = cid; rec.loaderVersion = l;
  } else if (loader === 'forge') {
    const fv = V.forge[mc]; if (!fv) throw new Error('No Forge build for ' + mc);
    const dest = path.join(app.getPath('userData'), 'installers', `forge-${mc}-${fv}-installer.jar`);
    const base = 'https://maven.minecraftforge.net/net/minecraftforge/forge/';
    try { await download(`${base}${mc}-${fv}/forge-${mc}-${fv}-installer.jar`, dest, rec.id); }
    catch { await download(`${base}${mc}-${fv}-${mc}/forge-${mc}-${fv}-${mc}-installer.jar`, dest, rec.id); } // old naming
    rec.installer = dest; rec.loaderVersion = fv;
  } else if (loader !== 'vanilla') throw new Error('Unsupported loader');
  cfg.installed = cfg.installed.filter(x => x.id !== rec.id).concat(rec);
  if (!cfg.defaultId) cfg.defaultId = rec.id;
  save(); log('info', 'Launcher', 'Installed ' + rec.id);
  return rec;
}

/* ---------- java ---------- */
function javaMajorOf(p) {
  try {
    const o = cp.spawnSync(p, ['-version'], { encoding: 'utf8', timeout: 8000 });
    const m = ((o.stderr || '') + (o.stdout || '')).match(/version "(\d+)(?:\.(\d+))?/);
    return !m ? 0 : (+m[1] === 1 ? +m[2] : +m[1]);
  } catch { return 0; }
}
function findJavas() {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java', f = [];
  const roots = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')].filter(Boolean);
  for (const r of roots) for (const s of ['Java', 'Eclipse Adoptium', 'Microsoft', 'Zulu', 'BellSoft', 'Amazon Corretto', 'AdoptOpenJDK', 'Semeru']) {
    let es; try { es = fs.readdirSync(path.join(r, s)); } catch { continue; }
    for (const e of es) { const j = path.join(r, s, e, 'bin', exe); if (fs.existsSync(j)) f.push(j); }
  }
  if (process.env.JAVA_HOME) { const j = path.join(process.env.JAVA_HOME, 'bin', exe); if (fs.existsSync(j)) f.push(j); }
  f.push('java'); return f;
}
function pickJava(need) {
  if (cfg.javaPath) return cfg.javaPath;
  const c = findJavas().map(p => ({ p, m: javaMajorOf(p) })).filter(x => x.m >= need).sort((a, b) => a.m - b.m);
  if (!c.length) throw new Error(`Java ${need} or newer was not found. Install it, or choose java.exe in Settings.`);
  return c[0].p;
}

/* ---------- launch ---------- */
async function launch(id) {
  if (running) throw new Error('The game is already running');
  const rec = cfg.installed.find(x => x.id === id);
  if (!rec) throw new Error('Version is not installed');
  const name = (cfg.player || '').trim();
  if (!/^\w{3,16}$/.test(name)) throw new Error('Player name must be 3-16 letters, digits or _');
  const java = pickJava(rec.javaMajor); log('info', 'Launcher', `Java: ${java}`);
  const l = new Client(); running = l;
  l.on('debug', m => log('debug', 'Launcher', m));
  l.on('data', m => log('info', 'Minecraft', String(m).trimEnd()));
  l.on('progress', p => send('progress', { id: id + ':game', type: p.type, task: p.task, total: p.total }));
  l.on('close', c => {
    running = null; send('status', { running: false, code: c });
    log(c ? 'warn' : 'info', 'Launcher', 'Game closed (' + c + ')');
    if (win && !win.isDestroyed() && !cfg.keepOpen) win.show();
  });
  const opts = {
    authorization: await Authenticator.getAuth(name), root: cfg.mcDir, javaPath: java,
    version: { number: rec.mc, type: 'release' },
    memory: { max: cfg.ram + 'M', min: Math.min(512, cfg.ram) + 'M' },
    customArgs: (cfg.jvmArgs || '').split(/\s+/).filter(Boolean), overrides: { detached: false }
  };
  if (rec.custom) { opts.version.custom = rec.custom; opts.overrides.minecraftJar = path.join(cfg.mcDir, 'versions', rec.mc, rec.mc + '.jar'); }
  if (rec.installer) opts.forge = rec.installer;
  const proc = await l.launch(opts);
  if (!proc) { running = null; throw new Error('Game failed to start. See Logs.'); }
  send('status', { running: true });
  if (!cfg.keepOpen && win) win.hide();
}

/* ---------- updates ---------- */
const num = v => String(v).split('.').map(n => parseInt(n) || 0);
function newer(a, b) { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
async function checkUpdate() {
  const cur = app.getVersion();
  if (REPO.startsWith('YOUR_')) return { current: cur, latest: cur, newer: false };
  const r = await jget(`https://api.github.com/repos/${REPO}/releases/latest`);
  const v = (r.tag_name || '').replace(/^v/, '');
  log('info', 'Launcher', `Updates: current ${cur}, latest ${v}`);
  return { current: cur, latest: v, newer: newer(v, cur), url: r.html_url };
}

/* ---------- ipc ---------- */
const fmt = l => `[${new Date(l.t).toISOString()}] ${l.level.toUpperCase()} ${l.src}: ${l.msg}`;
const H = {
  'cfg:get': () => cfg,
  'cfg:set': (_, p) => { Object.assign(cfg, p); save(); return cfg; },
  'versions': () => listVersions(),
  'install': (_, a) => install(a),
  'uninstall': (_, id) => { cfg.installed = cfg.installed.filter(x => x.id !== id); if (cfg.defaultId === id) cfg.defaultId = (cfg.installed[0] || {}).id || ''; save(); return cfg; },
  'launch': (_, id) => launch(id),
  'pickDir': async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; },
  'pickJava': async () => { const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'java', extensions: ['exe'] }] }); return r.canceled ? null : r.filePaths[0]; },
  'logs': () => logs,
  'logs:clear': () => { logs.length = 0; },
  'logs:export': async () => { const r = await dialog.showSaveDialog(win, { defaultPath: 'orvane-log.txt' }); if (!r.canceled) fs.writeFileSync(r.filePath, logs.map(fmt).join('\n')); },
  'update': () => checkUpdate(),
  'open': (_, u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); },
  'sys': () => ({ ram: Math.floor(os.totalmem() / 1048576), version: app.getVersion() })
};
for (const [k, f] of Object.entries(H)) ipcMain.handle(k, async (e, ...a) => {
  try { return { ok: true, v: await f(e, ...a) }; }
  catch (err) { log('error', 'Launcher', err.message); return { ok: false, e: err.message }; }
});

app.whenReady().then(() => {
  load();
  win = new BrowserWindow({ width: 1040, height: 700, minWidth: 760, minHeight: 540, backgroundColor: '#0b1117', title: 'Orvane', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  log('info', 'Launcher', 'Orvane started');
});
app.on('window-all-closed', () => app.quit());
