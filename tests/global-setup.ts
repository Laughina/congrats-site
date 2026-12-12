import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { testCoversDir, testDbUrl } from './db-url';

export default function setup() {
  fs.mkdirSync(path.resolve('data'), { recursive: true });
  fs.rmSync(testCoversDir, { recursive: true, force: true });
  fs.mkdirSync(testCoversDir, { recursive: true });

  const dbFile = testDbUrl.replace(/^file:/, '');
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    fs.rmSync(dbFile + suffix, { force: true });
  }

  fs.writeFileSync(dbFile, '');
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testDbUrl },
  });
}
