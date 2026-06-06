import path from 'path';
import fs from 'fs';

export const APP_ROOT = process.env.APP_ROOT || '/opt/mini-cpanel';
export const DATA_DIR = path.join(APP_ROOT, 'data');
export const SITES_DIR = path.join(APP_ROOT, 'sites');
export const BACKUPS_DIR = path.join(APP_ROOT, 'backups');
export const RELEASES_DIR = path.join(APP_ROOT, 'releases');
export const LOG_DIR = path.join(DATA_DIR, 'logs');
export const PUBLIC_DIR = path.join(APP_ROOT, 'backend', 'public');
export const SECURE_PATH_FILE = path.join(APP_ROOT, 'secure-path.txt');

export function ensureBaseDirs() {
  for (const dir of [DATA_DIR, SITES_DIR, BACKUPS_DIR, RELEASES_DIR, LOG_DIR, PUBLIC_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function securePath() {
  try {
    const raw = fs.readFileSync(SECURE_PATH_FILE, 'utf8').trim();
    return raw.startsWith('/') ? raw : `/${raw}`;
  } catch {
    return '/p-missing-secure-path/';
  }
}

export function normalizeSecurePath(p) {
  if (!p) return '/';
  let s = p.trim();
  if (!s.startsWith('/')) s = '/' + s;
  if (!s.endsWith('/')) s += '/';
  return s;
}
