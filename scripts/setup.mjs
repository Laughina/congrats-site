import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
fs.mkdirSync(path.join(root, 'data', 'covers'), { recursive: true });

const envFile = path.join(root, '.env');
if (!fs.existsSync(envFile)) {
  fs.copyFileSync(path.join(root, '.env.example'), envFile);
  console.log('Создан файл .env');
}

function run(command) {
  execSync(command, { stdio: 'inherit', env: process.env });
}

run('npx prisma generate');
run('npx prisma migrate deploy');
run('npx tsx prisma/seed.ts');
console.log('Готово. Запустите npm run dev и откройте http://localhost:4321');
