import os from 'os';
import { runSh } from '../utils/shell.js';
import { db } from './jsonDb.js';

export async function serverStats() {
  const disk = await runSh("df -h / | awk 'NR==2{print $2,$3,$4,$5}'").catch(e => ({ stdout: '' }));
  return {
    hostname: os.hostname(), uptime: os.uptime(), loadavg: os.loadavg(),
    totalMem: os.totalmem(), freeMem: os.freemem(), cpus: os.cpus().length,
    disk: disk.stdout.trim()
  };
}

export async function containerStats() {
  const out = await runSh(`docker stats --no-stream --format '{{json .}}' 2>/dev/null || true`);
  return out.stdout.trim().split('\n').filter(Boolean).map(line => { try { return JSON.parse(line); } catch { return { raw: line }; } });
}

export async function siteStats() {
  const sites = db.sites();
  const ps = await runSh(`docker ps -a --format '{{.Names}}|{{.Status}}' 2>/dev/null || true`);
  const status = Object.fromEntries(ps.stdout.trim().split('\n').filter(Boolean).map(l => l.split('|')));
  return sites.map(s => ({ ...s, dockerStatus: status[s.containerName] || 'missing' }));
}
