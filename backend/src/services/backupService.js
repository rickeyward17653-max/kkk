import fs from 'fs';
import path from 'path';
import { runSh } from '../utils/shell.js';
import { APP_ROOT, BACKUPS_DIR } from '../utils/paths.js';
import { log } from '../utils/logger.js';

function safeBackupName(name) {
  return String(name || '').replace(/[^a-zA-Z0-9._-]/g, '');
}

export async function createBackup(label = 'manual') {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `mini-cpanel-${safeBackupName(label)}-${stamp}.tar.gz`;
  const target = path.join(BACKUPS_DIR, name);
  const excludes = [
    "--exclude='backend/node_modules'",
    "--exclude='frontend/node_modules'",
    "--exclude='frontend/dist'",
    "--exclude='backups/*.tar.gz'"
  ].join(' ');
  await runSh(`cd ${APP_ROOT} && tar ${excludes} -czf ${JSON.stringify(target)} backend frontend scripts systemd data sites docker-compose.yml secure-path.txt VERSION 2>/dev/null`);
  log.backup('backup_created', { name, target });
  return { name, path: target, size: fs.statSync(target).size };
}

export function listBackups() {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  return fs.readdirSync(BACKUPS_DIR).filter(f => f.endsWith('.tar.gz')).sort().reverse().map(name => {
    const p = path.join(BACKUPS_DIR, name);
    const st = fs.statSync(p);
    return { name, size: st.size, createdAt: st.mtime.toISOString() };
  });
}

export async function restoreBackup(name) {
  name = safeBackupName(name);
  const p = path.join(BACKUPS_DIR, name);
  if (!fs.existsSync(p)) throw new Error('Backup not found');
  await runSh(`systemctl stop mini-cpanel || true`);
  await runSh(`cd ${APP_ROOT} && tar -xzf ${JSON.stringify(p)}`);
  await runSh(`systemctl daemon-reload && systemctl restart mini-cpanel`);
  log.backup('backup_restored', { name });
  return { ok: true, name };
}

export function deleteBackup(name) {
  name = safeBackupName(name);
  const p = path.join(BACKUPS_DIR, name);
  if (!fs.existsSync(p)) throw new Error('Backup not found');
  fs.unlinkSync(p);
  log.backup('backup_deleted', { name });
  return { ok: true };
}
