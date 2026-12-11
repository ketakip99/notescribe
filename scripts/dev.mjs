import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const separatorDir = path.join(root, 'separator');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const venvPython = path.join(separatorDir, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const pythonCommand = existsSync(venvPython) ? venvPython : python;

const web = spawn(process.execPath, [path.join(root, 'node_modules/next/dist/bin/next'), 'dev'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

const ai = spawn(pythonCommand, ['-m', 'uvicorn', 'server:app', '--host', '127.0.0.1', '--port', '8000'], {
  cwd: separatorDir,
  stdio: 'inherit',
  env: process.env,
});

let shuttingDown = false;
function stop(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of [web, ai]) if (child.exitCode === null) child.kill('SIGTERM');
  process.exitCode = code;
}

ai.on('error', () => {
  console.warn('\nAI vocal separation is unavailable. Set up separator/.venv using the README; the rest of Notescribe will still run.\n');
});
ai.on('exit', (code) => {
  if (!shuttingDown && code !== 0) {
    console.warn('\nAI vocal separation did not start. Install separator requirements; the rest of Notescribe will still run.\n');
  }
});
web.on('error', (error) => {
  console.error(`Could not start Next.js: ${error.message}`);
  stop(1);
});
web.on('exit', (code) => stop(code ?? 0));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
