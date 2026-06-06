import fs from 'fs';
import path from 'path';
import { nanoid } from 'nanoid';
import { db } from './jsonDb.js';
import { runSh } from '../utils/shell.js';
import { SITES_DIR, APP_ROOT } from '../utils/paths.js';
import { log } from '../utils/logger.js';

function safeName(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
}

function readJsonIfExists(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function freePort() {
  return 18080 + Math.floor(Math.random() * 25000);
}

export function detectFramework(siteDir) {
  const pkg = readJsonIfExists(path.join(siteDir, 'package.json'));
  const composer = readJsonIfExists(path.join(siteDir, 'composer.json'));
  if (composer?.require?.['laravel/framework']) return 'laravel';
  if (pkg) return 'node';
  if (fs.existsSync(path.join(siteDir, 'dist', 'index.html')) || fs.existsSync(path.join(siteDir, 'build', 'index.html')) || fs.existsSync(path.join(siteDir, 'index.html'))) return 'static';
  return 'static';
}

function dockerfileTemplate(framework) {
  return path.join(APP_ROOT, 'backend', 'templates', 'dockerfiles', `${framework}.Dockerfile`);
}

function normalizeGithubUrl(url) {
  const value = String(url || '').trim();
  if (!value) throw new Error('githubUrl is required');
  if (value.includes('/tree/')) throw new Error('Use repository root URL, not a /tree/main/folder URL');
  if (!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\.git)?$/.test(value) && !/^git@github\.com:[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(\.git)?$/.test(value)) {
    throw new Error('Only GitHub repository URLs are accepted for this deploy action');
  }
  return value;
}

function envFile(siteDir, site) {
  const f = path.join(siteDir, '.mini-cpanel.env');
  if (!fs.existsSync(f)) {
    fs.writeFileSync(f, `SITE_NAME=${site.siteName}\nSITE_ID=${site.id}\nDOMAIN=${site.domain || ''}\n`, { mode: 0o600 });
  }
  return f;
}

export async function deploySite({ siteName, githubUrl, domain, migrate = false }, user) {
  githubUrl = normalizeGithubUrl(githubUrl);
  const clean = safeName(siteName || domain || `site-${Date.now()}`);
  if (!clean) throw new Error('siteName is required');

  const existing = db.sites().find(s => s.siteName === clean || (domain && s.domain === domain));
  if (existing) throw new Error('Site name or domain already exists');

  const id = nanoid(10);
  const siteDir = path.join(SITES_DIR, clean);
  const sourceDir = path.join(siteDir, 'source');
  const dataDir = path.join(siteDir, 'data');
  const uploadsDir = path.join(siteDir, 'uploads');
  const logsDir = path.join(siteDir, 'logs');
  const imageName = `mini-cpanel-${clean}:${id}`;
  const containerName = `mini-cpanel-${clean}`;
  const port = freePort();

  fs.mkdirSync(siteDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });
  if (fs.existsSync(sourceDir)) throw new Error('Source directory already exists');

  log.deploy('deploy_start', { siteName: clean, githubUrl, user: user.id });
  await runSh(`git clone --depth=1 ${JSON.stringify(githubUrl)} ${JSON.stringify(sourceDir)}`);
  const framework = detectFramework(sourceDir);
  if (!fs.existsSync(path.join(sourceDir, 'Dockerfile'))) {
    fs.copyFileSync(dockerfileTemplate(framework), path.join(sourceDir, 'Dockerfile'));
  }

  if (framework === 'laravel' && !fs.existsSync(path.join(sourceDir, '.env')) && fs.existsSync(path.join(sourceDir, '.env.example'))) {
    fs.copyFileSync(path.join(sourceDir, '.env.example'), path.join(sourceDir, '.env'));
  }

  await runSh(`docker rm -f ${containerName} >/dev/null 2>&1 || true`);
  await runSh(`docker build -t ${imageName} ${JSON.stringify(sourceDir)}`);

  const siteDraft = { id, siteName: clean, githubUrl, domain, framework, ownerUserId: user.id };
  const env = envFile(siteDir, siteDraft);
  const volumes = [
    `-v ${JSON.stringify(dataDir)}:/data`,
    `-v ${JSON.stringify(uploadsDir)}:/uploads`,
    `-v ${JSON.stringify(logsDir)}:/logs`
  ].join(' ');

  await runSh(`docker run -d --restart unless-stopped --name ${containerName} --env-file ${JSON.stringify(env)} ${volumes} -p 0.0.0.0:${port}:8080 ${imageName}`);
  if (framework === 'laravel' && migrate) {
    await runSh(`docker exec ${containerName} sh -lc 'php artisan migrate --force || true'`);
  }

  const now = new Date().toISOString();
  const publicUrl = domain ? `http://${domain}` : `http://SERVER_IP:${port}`;
  const site = { id, siteName: clean, githubUrl, domain, framework, ownerUserId: user.id, siteDir, sourceDir, dataDir, uploadsDir, logsDir, containerName, imageName, localPort: port, publicPort: port, publicUrl, status: 'running', createdAt: now, updatedAt: now };
  const sites = db.sites(); sites.push(site); db.saveSites(sites);
  log.deploy('deploy_success', { siteId: id, siteName: clean, port });
  return site;
}

export async function dockerAction(site, action) {
  const map = { start: 'start', stop: 'stop', restart: 'restart' };
  if (!map[action]) throw new Error('invalid docker action');
  await runSh(`docker ${map[action]} ${site.containerName}`);
  const sites = db.sites();
  const i = sites.findIndex(s => s.id === site.id);
  if (i >= 0) { sites[i].status = action === 'stop' ? 'stopped' : 'running'; sites[i].updatedAt = new Date().toISOString(); db.saveSites(sites); }
  log.app(`site_${action}`, { siteId: site.id });
  return sites[i] || site;
}

export async function deleteSite(site) {
  await runSh(`docker rm -f ${site.containerName} >/dev/null 2>&1 || true`);
  await runSh(`docker rmi ${site.imageName} >/dev/null 2>&1 || true`);
  const sites = db.sites().filter(s => s.id !== site.id); db.saveSites(sites);
  log.app('delete_site', { siteId: site.id });
  return { ok: true };
}

export async function siteLogs(site, lines = 200) {
  const out = await runSh(`docker logs --tail ${Number(lines) || 200} ${site.containerName} 2>&1 || true`);
  return out.stdout;
}
