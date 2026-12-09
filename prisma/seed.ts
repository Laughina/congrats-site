import sharp from 'sharp';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/server/password';
import { createId, createSlug } from '../src/server/ids';
import { deleteCover, ensureCoverDir, processCover } from '../src/server/covers';

const prisma = new PrismaClient();

const DEMO_EMAIL = 'organizer@example.com';
const DEMO_PASSWORD = 'Demo12345';
const DEMO_NAME = 'Марина Соколова';

async function coverBuffer(from: string, to: string): Promise<Buffer> {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/>
      <stop offset="100%" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#g)"/>
  <circle cx="1280" cy="180" r="120" fill="rgba(255,255,255,0.12)"/>
  <circle cx="180" cy="760" r="70" fill="rgba(255,255,255,0.08)"/>
</svg>`;
  try {
    return await sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return sharp({
      create: { width: 1600, height: 900, channels: 3, background: from },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
  }
}

async function ensureCover(pageId: string, from: string, to: string) {
  const bytes = await coverBuffer(from, to);
  return processCover(bytes, { name: 'cover.jpg', type: 'image/jpeg' }, pageId);
}

async function main() {
  const full = process.argv.includes('--full');
  ensureCoverDir();
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { name: DEMO_NAME, passwordHash },
    create: {
      id: createId(),
      email: DEMO_EMAIL,
      name: DEMO_NAME,
      passwordHash,
    },
  });

  if (!full) {
    console.log(`Демо-организатор: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
    console.log('Кабинет пустой — страницу для защиты создайте в редакторе.');
    console.log('Готовый пример: npm run seed:full');
    return;
  }

  await ensureSample(user.id, {
    title: 'С юбилеем!',
    recipientName: 'Елена Викторовна',
    occasion: 'jubilee',
    greeting:
      'Елена Викторовна, в этот день хочется сказать простое и тёплое: спасибо, что вы есть.\n\nПусть впереди будет здоровье, спокойные вечера и люди, с которыми хорошо молчать и смеяться. Мы собрали пожелания гостей на одной странице — перечитывайте, когда захочется вернуться в этот день.',
    status: 'published',
    colors: ['#4a1c28', '#b08948'] as const,
    wishes: [
      {
        authorName: 'Ирина',
        text: 'Елена Викторовна, пусть рядом будут любимые люди, а в доме — свет.',
        status: 'approved',
      },
      {
        authorName: 'Павел',
        text: 'Крепкого здоровья и новых путешествий! Жду рассказов.',
        status: 'pending',
      },
      {
        authorName: 'Случайный гость',
        text: 'Тестовая запись, которую не стоит показывать на странице.',
        status: 'rejected',
      },
    ],
  });

  await ensureSample(user.id, {
    title: 'С днём рождения, Артём!',
    recipientName: 'Артём',
    occasion: 'birthday',
    greeting: 'Черновик поздравления. Его ещё нельзя открыть по ссылке — сначала нужно опубликовать.',
    status: 'draft',
    colors: ['#5c2a2a', '#d09262'] as const,
    wishes: [],
  });

  console.log(`Демо-организатор: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log('Добавлены пример «С юбилеем!» и черновик ко дню рождения.');
}

async function ensureSample(
  ownerId: string,
  sample: {
    title: string;
    recipientName: string;
    occasion: string;
    greeting: string;
    status: 'draft' | 'published';
    colors: readonly [string, string];
    wishes: { authorName: string; text: string; status: string }[];
  },
) {
  const existing = await prisma.page.findFirst({
    where: { ownerId, title: sample.title },
  });
  if (existing) {
    // Обложку демо-страницы собираем заново: в ней нет текста,
    // заголовок страница рисует сама поверх картинки.
    if (existing.coverBase) deleteCover(existing.coverBase);
    const cover = await ensureCover(existing.id, sample.colors[0], sample.colors[1]);
    await prisma.page.update({
      where: { id: existing.id },
      data: { coverBase: cover.base, coverWidths: cover.widths.join(',') },
    });
    return;
  }

  const id = createId();
  const cover = await ensureCover(id, sample.colors[0], sample.colors[1]);
  await prisma.page.create({
    data: {
      id,
      ownerId,
        slug: createSlug(),
      occasion: sample.occasion,
      recipientName: sample.recipientName,
      title: sample.title,
      greeting: sample.greeting,
      coverBase: cover.base,
      coverWidths: cover.widths.join(','),
      status: sample.status,
      publishedAt: sample.status === 'published' ? new Date() : null,
      wishes: {
        create: sample.wishes.map((wish) => ({
          id: createId(),
          authorName: wish.authorName,
          text: wish.text,
          status: wish.status,
        })),
      },
    },
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
