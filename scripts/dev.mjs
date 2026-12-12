#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function launch(label, args) {
  const child = spawn(npmCmd, args, {
    cwd: repoRoot,
    shell: isWin,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefixStream = (stream, target) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        target.write(`[${label}] ${line}\n`);
      }
    });
    stream.on('end', () => {
      if (buffer.length > 0) target.write(`[${label}] ${buffer}\n`);
    });
  };

  prefixStream(child.stdout, process.stdout);
  prefixStream(child.stderr, process.stderr);
  return child;
}

console.log('Starting IT004 Backend (http://127.0.0.1:3001) + Frontend (http://127.0.0.1:3000)...');
console.log('Press Ctrl+C to stop both services.\n');

const backend = launch('backend', ['run', 'backend:dev']);
const frontend = launch('frontend', ['run', 'frontend:dev']);

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of [frontend, backend]) {
    if (!child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

backend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev] Backend exited unexpectedly (code ${code ?? 1}). Stopping frontend...`);
    shutdown(code ?? 1);
  }
});

frontend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`[dev] Frontend exited unexpectedly (code ${code ?? 1}). Stopping backend...`);
    shutdown(code ?? 1);
  }
});
