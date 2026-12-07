import {spawn} from 'node:child_process';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const children = [
  spawn(process.execPath, ['--env-file-if-exists=.env', 'apps/api/src/server.mjs'], {stdio: 'inherit'}),
  spawn(npmCmd, ['run', 'dev', '--workspace=@nodepath/web'], {stdio: 'inherit', shell: process.platform === 'win32'})
];

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on('error', () => stop(1));
  child.on('exit', code => {
    if (!stopping) stop(code || 0);
  });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
