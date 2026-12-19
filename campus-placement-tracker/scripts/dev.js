import { spawn } from 'node:child_process';

const programs = [
  ['--env-file-if-exists=.env', '--watch', 'server/index.js'],
  ['node_modules/vite/bin/vite.js'],
];
const children = programs.map((args) => spawn(process.execPath, args, { stdio: 'inherit' }));
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill();
}
for (const child of children) {
  child.on('exit', (code) => stop(code ?? 1));
  child.on('error', (error) => {
    console.error(error.message);
    stop(1);
  });
}
process.once('SIGINT', () => stop(0));
process.once('SIGTERM', () => stop(0));
