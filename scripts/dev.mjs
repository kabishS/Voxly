import { spawn } from 'node:child_process';

const server = spawn('npm run dev:server', {
  stdio: 'inherit',
  shell: true,
});

const client = spawn('npm run dev:client', {
  stdio: 'inherit',
  shell: true,
});

function shutdown(signal) {
  server.kill(signal);
  client.kill(signal);
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
server.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
client.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
