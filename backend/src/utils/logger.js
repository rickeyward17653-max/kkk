import fs from 'fs';
import path from 'path';
import { LOG_DIR } from './paths.js';

function write(file, event, payload = {}) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const line = JSON.stringify({ ts: new Date().toISOString(), event, ...payload }) + '\n';
  fs.appendFileSync(path.join(LOG_DIR, file), line);
}

export const log = {
  app: (event, payload) => write('app.log', event, payload),
  auth: (event, payload) => write('auth.log', event, payload),
  deploy: (event, payload) => write('deploy.log', event, payload),
  backup: (event, payload) => write('backup.log', event, payload),
};
