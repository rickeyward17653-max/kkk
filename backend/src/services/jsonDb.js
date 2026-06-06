import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../utils/paths.js';

const defaults = {
  'users.json': [],
  'sites.json': [],
  'settings.json': {
    appName: 'Mini SaaS cPanel PRO MAX',
    publicBaseUrl: '',
    sslEmail: '',
    proxy: 'nginx',
    createdAt: new Date().toISOString()
  }
};

function file(name) {
  return path.join(DATA_DIR, name);
}

function ensure(name) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const f = file(name);
  if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8').trim() === '') {
    fs.writeFileSync(f, JSON.stringify(defaults[name] ?? {}, null, 2));
  }
}

export function readJson(name) {
  ensure(name);
  const raw = fs.readFileSync(file(name), 'utf8');
  return JSON.parse(raw || 'null');
}

export function writeJson(name, data) {
  ensure(name);
  const tmp = file(name) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file(name));
}

export const db = {
  users: () => readJson('users.json'),
  saveUsers: data => writeJson('users.json', data),
  sites: () => readJson('sites.json'),
  saveSites: data => writeJson('sites.json', data),
  settings: () => readJson('settings.json'),
  saveSettings: data => writeJson('settings.json', data),
};
