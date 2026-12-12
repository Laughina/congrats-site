import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

// Отдельная база на каждый прогон, чтобы старые страницы тестов не мешали демо-данным.
const dbFile = path.resolve('data/e2e.db');
for (const suffix of ['', '-journal', '-wal', '-shm']) {
  fs.rmSync(dbFile + suffix, { force: true });
}
fs.rmSync(path.resolve('data/e2e-covers'), { recursive: true, force: true });
fs.mkdirSync(path.resolve('data/e2e-covers'), { recursive: true });

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', shell: true, env: process.env });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} завершился с кодом ${code}`));
    });
  });
}

fs.writeFileSync(dbFile, '');
await run('npx', ['prisma', 'migrate', 'deploy']);
await run('npx', ['tsx', 'prisma/seed.ts', '--full']);

const dev = spawn('npx', ['astro', 'dev', '--force', '--port', '4400', '--host', '127.0.0.1'], {
  stdio: 'inherit',
  shell: true,
  env: process.env,
});

dev.on('exit', (code) => process.exit(code ?? 0));
