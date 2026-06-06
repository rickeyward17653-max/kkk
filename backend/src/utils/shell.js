import { spawn } from 'child_process';

export function run(cmd, args = [], opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { shell: false, ...opts });
    let stdout = '', stderr = '';
    child.stdout?.on('data', d => stdout += d.toString());
    child.stderr?.on('data', d => stderr += d.toString());
    child.on('error', reject);
    child.on('close', code => {
      const result = { code, stdout, stderr, command: [cmd, ...args].join(' ') };
      code === 0 ? resolve(result) : reject(Object.assign(new Error(stderr || stdout || `Command failed: ${cmd}`), result));
    });
  });
}

export async function runSh(script, opts = {}) {
  return run('/bin/bash', ['-lc', script], opts);
}
