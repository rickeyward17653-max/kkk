import express from 'express';
import session from 'express-session';
import FileStoreFactory from 'session-file-store';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import fs from 'fs/promises';
import fss from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { spawn } from 'child_process';

const APP_DIR = process.env.APP_DIR || '/opt/mini-cpanel';
const DATA_DIR = path.join(APP_DIR, 'data');
const SITES_DIR = path.join(APP_DIR, 'sites');
const BACKUPS_DIR = path.join(APP_DIR, 'backups');
const LOG_DIR = path.join(DATA_DIR, 'logs');
const PUBLIC_DIR = path.join(APP_DIR, 'backend', 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const FileStore = FileStoreFactory(session);

const files = {
  env: path.join(DATA_DIR, 'env'),
  users: path.join(DATA_DIR, 'users.json'),
  sites: path.join(DATA_DIR, 'sites.json'),
  settings: path.join(DATA_DIR, 'settings.json')
};

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(SITES_DIR, { recursive: true });
  await fs.mkdir(BACKUPS_DIR, { recursive: true });
  await fs.mkdir(LOG_DIR, { recursive: true });
  await fs.mkdir(path.join(DATA_DIR, 'sessions'), { recursive: true });
}

function parseEnv(text='') {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

async function readEnv() {
  try { return parseEnv(await fs.readFile(files.env, 'utf8')); } catch { return {}; }
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch { return fallback; }
}

async function writeJson(file, data) {
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}

async function logLine(name, line) {
  const safe = String(name || 'app').replace(/[^a-zA-Z0-9._-]/g, '_');
  await fs.appendFile(path.join(LOG_DIR, `${safe}.log`), `[${new Date().toISOString()}] ${line}\n`);
}

function run(cmd, args=[], opts={}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: opts.cwd || APP_DIR, env: { ...process.env, ...(opts.env || {}) }, shell: false });
    let stdout='', stderr='';
    child.stdout.on('data', d => { stdout += d.toString(); opts.onData?.(d.toString()); });
    child.stderr.on('data', d => { stderr += d.toString(); opts.onData?.(d.toString()); });
    child.on('close', code => resolve({ code, stdout, stderr }));
    child.on('error', err => resolve({ code: 127, stdout, stderr: String(err.message || err) }));
  });
}

function requireAuth(req, res, next) {
  if (req.session?.user) return next();
  res.status(401).json({ ok: false, error: 'Unauthorized' });
}

function validateSiteName(name) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,38}[a-zA-Z0-9]$/.test(String(name || ''))) {
    throw new Error('Invalid site name. Use 3-40 chars: letters, numbers, dash, underscore.');
  }
  return String(name);
}

function validateRepoUrl(url) {
  const s = String(url || '').trim();
  if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/.test(s)) {
    throw new Error('Invalid GitHub repo URL. Only https://github.com/owner/repo(.git) is allowed.');
  }
  return s.endsWith('.git') ? s : `${s}.git`;
}

function detectKind(sourceDir) {
  const has = f => fss.existsSync(path.join(sourceDir, f));
  if (has('artisan') && has('composer.json')) return 'laravel';
  if (has('package.json')) return 'node';
  return 'static';
}

function dockerfileFor(kind) {
  if (kind === 'laravel') return `FROM php:8.3-cli\nRUN apt-get update && apt-get install -y git unzip libzip-dev && docker-php-ext-install pdo_mysql zip && rm -rf /var/lib/apt/lists/*\nCOPY --from=composer:2 /usr/bin/composer /usr/bin/composer\nWORKDIR /app\nCOPY . /app\nRUN composer install --no-dev --no-interaction --prefer-dist || true\nEXPOSE 8080\nCMD ["php","-S","0.0.0.0:8080","-t","public"]\n`;
  if (kind === 'node') return `FROM node:20-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install --omit=dev || npm install\nCOPY . .\nRUN npm run build || true\nEXPOSE 8080\nCMD ["sh","-lc","npm start || npm run preview -- --host 0.0.0.0 --port 8080 || npx serve -s dist -l 8080 || node server.js"]\n`;
  return `FROM nginx:alpine\nCOPY . /usr/share/nginx/html\nEXPOSE 80\n`;
}

async function nextPort(sites) {
  const used = new Set((sites || []).map(s => Number(s.port)).filter(Boolean));
  for (let p=3100; p<3999; p++) if (!used.has(p)) return p;
  throw new Error('No free app port in 3100-3998');
}

async function ensureAdmin() {
  const env = await readEnv();
  let users = await readJson(files.users, []);
  if (!Array.isArray(users)) users = [];
  const adminUser = env.ADMIN_USER || 'admin';
  const adminPass = env.ADMIN_PASS || crypto.randomBytes(12).toString('hex');
  if (!users.find(u => u.username === adminUser)) {
    users.push({
      id: crypto.randomUUID(),
      username: adminUser,
      passwordHash: await bcrypt.hash(adminPass, 12),
      role: 'admin',
      createdAt: new Date().toISOString()
    });
    await writeJson(files.users, users);
  }
  let settings = await readJson(files.settings, null);
  if (!settings) {
    settings = { panelName: 'Mini cPanel PRO MAX', publicUrl: '', cyberPanelEnabled: true, updatedAt: new Date().toISOString() };
    await writeJson(files.settings, settings);
  }
  if (!fss.existsSync(files.sites)) await writeJson(files.sites, []);
}

const app = express();
await ensureDirs();
await ensureAdmin();
const env = await readEnv();

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(morgan('combined'));
app.use(express.json({ limit: '2mb' }));
app.use(session({
  name: 'mini_cpanel_sid',
  store: new FileStore({ path: path.join(DATA_DIR, 'sessions'), retries: 0 }),
  secret: env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: false, maxAge: 1000 * 60 * 60 * 12 }
}));

app.get('/health', async (req, res) => res.json({ ok: true, service: 'mini-cpanel', time: new Date().toISOString() }));

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  const users = await readJson(files.users, []);
  const user = users.find(u => u.username === String(username || ''));
  if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) {
    await logLine('auth', `failed login user=${username || ''} ip=${req.ip}`);
    return res.status(401).json({ ok: false, error: 'Invalid username or password' });
  }
  req.session.user = { id: user.id, username: user.username, role: user.role || 'admin' };
  await logLine('auth', `login user=${user.username} ip=${req.ip}`);
  res.json({ ok: true, user: req.session.user });
});

app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/me', (req, res) => res.json({ ok: true, user: req.session?.user || null }));

app.get('/api/dashboard', requireAuth, async (req, res) => {
  const sites = await readJson(files.sites, []);
  const backups = await fs.readdir(BACKUPS_DIR).catch(() => []);
  const running = sites.filter(s => s.status === 'running').length;
  res.json({ ok: true, data: { sites: sites.length, running, stopped: sites.length - running, backups: backups.length, node: process.version, uptime: process.uptime(), appDir: APP_DIR } });
});

app.get('/api/sites', requireAuth, async (req, res) => res.json({ ok: true, sites: await readJson(files.sites, []) }));

app.post('/api/sites', requireAuth, async (req, res) => {
  try {
    const name = validateSiteName(req.body?.name);
    const sites = await readJson(files.sites, []);
    if (sites.find(s => s.name === name)) return res.status(409).json({ ok: false, error: 'Site already exists' });
    const site = { id: crypto.randomUUID(), name, type: 'empty', status: 'created', createdAt: new Date().toISOString(), path: path.join(SITES_DIR, name) };
    await fs.mkdir(site.path, { recursive: true });
    sites.push(site); await writeJson(files.sites, sites);
    res.json({ ok: true, site });
  } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
});


app.post('/api/sites/:id/start', requireAuth, async (req, res) => {
  const sites = await readJson(files.sites, []);
  const site = sites.find(s => s.id === req.params.id || s.name === req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'Site not found' });
  if (!site.container) return res.status(400).json({ ok: false, error: 'Site has no container yet' });
  const r = await run('docker', ['start', site.container]);
  if (r.code !== 0) return res.status(500).json({ ok: false, error: r.stderr || r.stdout });
  site.status = 'running'; site.updatedAt = new Date().toISOString();
  await writeJson(files.sites, sites); await logLine(site.name, 'container started');
  res.json({ ok: true, site });
});

app.post('/api/sites/:id/stop', requireAuth, async (req, res) => {
  const sites = await readJson(files.sites, []);
  const site = sites.find(s => s.id === req.params.id || s.name === req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'Site not found' });
  if (!site.container) return res.status(400).json({ ok: false, error: 'Site has no container yet' });
  const r = await run('docker', ['stop', site.container]);
  if (r.code !== 0) return res.status(500).json({ ok: false, error: r.stderr || r.stdout });
  site.status = 'stopped'; site.updatedAt = new Date().toISOString();
  await writeJson(files.sites, sites); await logLine(site.name, 'container stopped');
  res.json({ ok: true, site });
});

app.post('/api/sites/:id/delete', requireAuth, async (req, res) => {
  let sites = await readJson(files.sites, []);
  const site = sites.find(s => s.id === req.params.id || s.name === req.params.id);
  if (!site) return res.status(404).json({ ok: false, error: 'Site not found' });
  if (site.container) await run('docker', ['rm', '-f', site.container]);
  sites = sites.filter(s => s.id !== site.id);
  await writeJson(files.sites, sites); await logLine(site.name, 'site deleted from panel');
  res.json({ ok: true });
});

app.post('/api/deploy', requireAuth, async (req, res) => {
  const started = new Date().toISOString();
  let name = '';
  try {
    name = validateSiteName(req.body?.name);
    const repoUrl = validateRepoUrl(req.body?.repoUrl);
    let sites = await readJson(files.sites, []);
    if (sites.find(s => s.name === name)) throw new Error('Site name already exists');
    const siteDir = path.join(SITES_DIR, name);
    const sourceDir = path.join(siteDir, 'source');
    await fs.mkdir(siteDir, { recursive: true });
    await logLine(name, `Deploy started repo=${repoUrl}`);
    let r = await run('git', ['clone', '--depth', '1', repoUrl, sourceDir], { onData: d => logLine(name, d.trim()).catch(()=>{}) });
    if (r.code !== 0) throw new Error(`git clone failed: ${r.stderr || r.stdout}`);
    const kind = detectKind(sourceDir);
    await fs.writeFile(path.join(siteDir, 'Dockerfile'), dockerfileFor(kind));
    const image = `mini-cpanel-${name}:latest`.toLowerCase().replace(/_/g, '-');
    r = await run('docker', ['build', '-t', image, '-f', path.join(siteDir, 'Dockerfile'), sourceDir], { onData: d => logLine(name, d.trim()).catch(()=>{}) });
    if (r.code !== 0) throw new Error(`docker build failed: ${r.stderr || r.stdout}`);
    const port = await nextPort(sites);
    const container = `mini-cpanel-${name}`.toLowerCase().replace(/_/g, '-');
    await run('docker', ['rm', '-f', container]);
    const targetPort = kind === 'static' ? '80' : '8080';
    r = await run('docker', ['run', '-d', '--restart', 'unless-stopped', '--name', container, '-p', `${port}:${targetPort}`, image]);
    if (r.code !== 0) throw new Error(`docker run failed: ${r.stderr || r.stdout}`);
    const site = { id: crypto.randomUUID(), name, repoUrl, type: kind, image, container, port, status: 'running', createdAt: started, updatedAt: new Date().toISOString(), path: siteDir, url: `http://${req.hostname}:${port}` };
    sites.push(site); await writeJson(files.sites, sites);
    await logLine(name, `Deploy success container=${container} port=${port} type=${kind}`);
    res.json({ ok: true, site });
  } catch (e) {
    if (name) await logLine(name, `Deploy failed: ${e.message}`).catch(()=>{});
    res.status(400).json({ ok: false, error: e.message });
  }
});

app.get('/api/backups', requireAuth, async (req, res) => {
  const entries = await fs.readdir(BACKUPS_DIR, { withFileTypes: true }).catch(() => []);
  const backups = [];
  for (const e of entries) if (e.isFile() && e.name.endsWith('.tar.gz')) {
    const st = await fs.stat(path.join(BACKUPS_DIR, e.name));
    backups.push({ name: e.name, size: st.size, createdAt: st.mtime.toISOString() });
  }
  backups.sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ ok: true, backups });
});

app.post('/api/backups', requireAuth, async (req, res) => {
  const name = `backup-${new Date().toISOString().replace(/[:.]/g,'-')}.tar.gz`;
  const out = path.join(BACKUPS_DIR, name);
  const args = ['-czf', out, '-C', APP_DIR, 'data', 'sites', 'backend', 'frontend'];
  const r = await run('tar', args);
  if (r.code !== 0) return res.status(500).json({ ok:false, error: r.stderr || r.stdout });
  await logLine('backup', `created ${name}`);
  res.json({ ok: true, backup: { name } });
});

app.get('/api/monitor', requireAuth, async (req, res) => {
  const diskRaw = await run('df', ['-B1', APP_DIR]);
  const diskHuman = await run('df', ['-h', APP_DIR]);
  const docker = await run('docker', ['ps', '--format', '{{.Names}}|{{.Status}}|{{.Ports}}']);
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  let disk = { text: diskHuman.stdout.trim(), percent: 0 };
  const lines = diskRaw.stdout.trim().split('\n');
  if (lines[1]) {
    const parts = lines[1].trim().split(/\s+/);
    const size = Number(parts[1] || 0), usedDisk = Number(parts[2] || 0);
    disk = { total: size, used: usedDisk, free: Number(parts[3] || 0), percent: size ? usedDisk / size * 100 : 0, text: diskHuman.stdout.trim() };
  }
  const uptime = os.uptime();
  const uptimeText = `${Math.floor(uptime / 86400)}d ${Math.floor((uptime % 86400) / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`;
  res.json({ ok: true, monitor: {
    uptime,
    uptimeText,
    load: os.loadavg(),
    cpus: os.cpus().length,
    memory: { total, free, used, percent: total ? used / total * 100 : 0 },
    disk,
    docker: docker.stdout.split('\n').filter(Boolean).map(l => { const [name,status,ports]=l.split('|'); return { name,status,ports }; })
  } });
});

app.get('/api/logs', requireAuth, async (req, res) => {
  const entries = await fs.readdir(LOG_DIR, { withFileTypes: true }).catch(() => []);
  const base = entries.filter(e => e.isFile()).map(e => e.name).sort();
  if (!base.includes('journal-mini-cpanel.log')) base.push('journal-mini-cpanel.log');
  res.json({ ok: true, logs: base });
});

app.get('/api/logs/:name', requireAuth, async (req, res) => {
  const name = String(req.params.name || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!name.endsWith('.log')) return res.status(400).type('text/plain').send('Invalid log name');
  if (name === 'journal-mini-cpanel.log') {
    const r = await run('journalctl', ['-u', 'mini-cpanel', '-n', '300', '--no-pager']);
    return res.type('text/plain').send(r.stdout || r.stderr || 'No journal output');
  }
  const file = path.join(LOG_DIR, name);
  const text = await fs.readFile(file, 'utf8').catch(() => '');
  res.type('text/plain').send(text.split('\n').slice(-500).join('\n'));
});

app.get('/api/settings', requireAuth, async (req, res) => res.json({ ok: true, settings: await readJson(files.settings, {}) }));
app.post('/api/settings', requireAuth, async (req, res) => {
  const current = await readJson(files.settings, {});
  const allowed = ['panelName', 'publicUrl', 'cyberPanelEnabled'];
  for (const k of Object.keys(req.body || {})) if (allowed.includes(k)) current[k] = req.body[k];
  current.updatedAt = new Date().toISOString();
  await writeJson(files.settings, current);
  res.json({ ok: true, settings: current });
});

async function cyberStatus(req) {
  const serviceCandidates = ['lscpd', 'cyberpanel', 'lsws'];
  let service = 'not-found', active = false;
  for (const svc of serviceCandidates) {
    const exists = await run('systemctl', ['status', svc]);
    if (exists.code === 0 || exists.stdout || exists.stderr.includes('Loaded:')) {
      const a = await run('systemctl', ['is-active', svc]);
      service = svc; active = a.stdout.trim() === 'active'; break;
    }
  }
  const port = await run('bash', ['-lc', "ss -tulnp | grep -E ':(8090)\\b' || true"]);
  const host = req.hostname || req.headers.host?.split(':')[0] || '127.0.0.1';
  return { installed: fss.existsSync('/usr/local/CyberCP') || fss.existsSync('/usr/local/lsws') || service !== 'not-found', active, service, portOpen: Boolean(port.stdout.trim()), portRaw: port.stdout.trim(), url: `https://${host}:8090` };
}

app.get('/api/cyberpanel/status', requireAuth, async (req, res) => {
  res.json({ ok: true, ...(await cyberStatus(req)) });
});

app.post('/api/cyberpanel/start', requireAuth, async (req, res) => {
  const st = await cyberStatus(req);
  if (st.service === 'not-found') return res.status(404).json({ ok: false, error: 'CyberPanel service not found. Chạy scripts/cyberpanel-install-safe hoặc cài CyberPanel trước.' });
  const r = await run('systemctl', ['start', st.service]);
  await logLine('cyberpanel', `start ${st.service}: ${r.stdout || r.stderr}`);
  res.json({ ok: r.code === 0, message: r.code === 0 ? 'CyberPanel started' : (r.stderr || r.stdout), status: await cyberStatus(req) });
});

app.post('/api/cyberpanel/stop', requireAuth, async (req, res) => {
  const st = await cyberStatus(req);
  if (st.service === 'not-found') return res.status(404).json({ ok: false, error: 'CyberPanel service not found' });
  const r = await run('systemctl', ['stop', st.service]);
  await logLine('cyberpanel', `stop ${st.service}: ${r.stdout || r.stderr}`);
  res.json({ ok: r.code === 0, message: r.code === 0 ? 'CyberPanel stopped' : (r.stderr || r.stdout), status: await cyberStatus(req) });
});

app.post('/api/cyberpanel/restart', requireAuth, async (req, res) => {
  const st = await cyberStatus(req);
  if (st.service === 'not-found') return res.status(404).json({ ok: false, error: 'CyberPanel service not found' });
  const r = await run('systemctl', ['restart', st.service]);
  await logLine('cyberpanel', `restart ${st.service}: ${r.stdout || r.stderr}`);
  res.json({ ok: r.code === 0, message: r.code === 0 ? 'CyberPanel restarted' : (r.stderr || r.stdout), status: await cyberStatus(req) });
});

app.get('/api/cyberpanel/logs', requireAuth, async (req, res) => {
  const st = await cyberStatus(req);
  const logs = [];
  const installLog = path.join(LOG_DIR, 'cyberpanel-install.log');
  if (fss.existsSync(installLog)) logs.push(await fs.readFile(installLog, 'utf8').catch(() => ''));
  if (st.service !== 'not-found') {
    const r = await run('journalctl', ['-u', st.service, '-n', '220', '--no-pager']);
    logs.push(r.stdout || r.stderr || '');
  }
  res.type('text/plain').send(logs.join('\n\n--- journal ---\n\n') || 'No CyberPanel logs found');
});

app.use(express.static(PUBLIC_DIR));
app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

app.listen(PORT, HOST, () => console.log(`Mini cPanel listening on ${HOST}:${PORT}`));
