import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/server/db';
import { ServiceError } from '../../src/server/errors';
import { processCover } from '../../src/server/covers';
import {
  createPageApi,
  createWishApi,
  getPageApi,
  listPagesApi,
  listWishesApi,
  loginApi,
  publicPageApi,
  publicWishesApi,
  publishPageApi,
  registerApi,
  setWishStatusApi,
  unpublishPageApi,
  updatePageApi,
} from '../../src/server/http';
import { COVER_BROKEN, MAX_COVER_BYTES } from '../../src/shared/validate';
import { testCoversDir } from '../db-url';

type PageBody = {
  page: {
    id: string;
    slug: string;
    greeting: string;
    status: string;
    coverUrl: string | null;
  };
};

type WishBody = {
  wishes: { id: string; text: string; status: string; statusLabel: string }[];
};

beforeEach(async () => {
  await prisma.wish.deleteMany();
  await prisma.page.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  fs.mkdirSync(testCoversDir, { recursive: true });
});

describe('правила сервера — сценарий защиты', () => {
  it('закрывает черновик, прячет пожелания до модерации и гасит ссылку после снятия', async () => {
    const owner = await register('owner@example.com', 'Марина');
    const stranger = await register('stranger@example.com', 'Олег');
    const image = await jpeg(1400, 800);

    const created = await createPageApi(
      formRequest(
        '/api/pages',
        {
          occasion: 'jubilee',
          recipientName: 'Елена',
          title: 'С юбилеем, тест',
          greeting: 'Тёплые слова для Елены',
        },
        { name: 'cover.jpg', type: 'image/jpeg', bytes: image },
        owner.cookie,
      ),
    );
    expect(created.status).toBe(201);
    const page = (created.body as PageBody).page;
    expect(page.status).toBe('draft');
    expect(page.coverUrl).toBeTruthy();

    const hidden = await publicPageApi(page.slug);
    expect(hidden.status).toBe(404);

    const rejectedWish = await createWishApi(
      jsonRequest(`/api/public/${page.slug}/wishes`, { authorName: 'Гость', text: 'Рано' }),
      page.slug,
    );
    expect(rejectedWish.status).toBe(404);
    expect(await prisma.wish.count()).toBe(0);

    const strangerPublish = await publishPageApi(
      jsonRequest(`/api/pages/${page.id}/publish`, {}, stranger.cookie, 'POST'),
      page.id,
    );
    expect(strangerPublish.status).toBe(403);

    const published = await publishPageApi(
      jsonRequest(`/api/pages/${page.id}/publish`, {}, owner.cookie, 'POST'),
      page.id,
    );
    expect(published.status).toBe(200);

    const strangerList = await listWishesApi(jsonRequest(`/api/pages/${page.id}/wishes`, {}, stranger.cookie, 'GET'), page.id);
    expect(strangerList.status).toBe(403);
    const strangerPages = await listPagesApi(jsonRequest('/api/pages', {}, stranger.cookie, 'GET'));
    expect(JSON.stringify(strangerPages.body)).not.toContain(page.id);

    const open = await publicPageApi(page.slug);
    expect(open.status).toBe(200);
    expect(JSON.stringify(open.body)).toContain('Тёплые слова для Елены');
    expect(JSON.stringify((open.body as { page: { wishes: unknown[] } }).page.wishes)).toBe('[]');

    const first = await createWishApi(
      jsonRequest(`/api/public/${page.slug}/wishes`, { authorName: 'Ольга', text: 'Счастья и здоровья' }),
      page.slug,
    );
    const second = await createWishApi(
      jsonRequest(`/api/public/${page.slug}/wishes`, { authorName: 'Игорь', text: 'Это пожелание отклонят' }),
      page.slug,
    );
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect((first.body as { wish: { statusLabel: string } }).wish.statusLabel).toBe('На модерации');

    const empty = await createWishApi(
      jsonRequest(`/api/public/${page.slug}/wishes`, { authorName: '   ', text: '   ' }),
      page.slug,
    );
    expect(empty.status).toBe(400);

    const stillHidden = await publicWishesApi(page.slug);
    expect(stillHidden.status).toBe(200);
    expect((stillHidden.body as WishBody).wishes).toEqual([]);
    const publicJson = JSON.stringify(await publicPageApi(page.slug));
    expect(publicJson).not.toContain('Счастья и здоровья');
    expect(publicJson).not.toContain('Это пожелание отклонят');

    const queue = await listWishesApi(jsonRequest(`/api/pages/${page.id}/wishes`, {}, owner.cookie, 'GET'), page.id);
    expect(queue.status).toBe(200);
    const wishes = (queue.body as WishBody).wishes;
    expect(wishes).toHaveLength(2);
    expect(wishes.every((wish) => wish.statusLabel === 'На модерации')).toBe(true);

    const approved = wishes.find((wish) => wish.text === 'Счастья и здоровья');
    const rejected = wishes.find((wish) => wish.text === 'Это пожелание отклонят');
    expect(approved && rejected).toBeTruthy();

    const strangerDecision = await setWishStatusApi(
      jsonRequest(`/api/wishes/${approved!.id}/status`, { status: 'approved' }, stranger.cookie),
      approved!.id,
    );
    expect(strangerDecision.status).toBe(403);

    expect((await setWishStatusApi(jsonRequest(`/api/wishes/${approved!.id}/status`, { status: 'approved' }, owner.cookie), approved!.id)).status).toBe(200);
    expect((await setWishStatusApi(jsonRequest(`/api/wishes/${rejected!.id}/status`, { status: 'rejected' }, owner.cookie), rejected!.id)).status).toBe(200);

    const after = await publicWishesApi(page.slug);
    const visible = (after.body as WishBody).wishes;
    expect(visible.map((wish) => wish.text)).toEqual(['Счастья и здоровья']);

    const closed = await unpublishPageApi(
      jsonRequest(`/api/pages/${page.id}/unpublish`, {}, owner.cookie, 'POST'),
      page.id,
    );
    expect(closed.status).toBe(200);
    expect((closed.body as PageBody).page.status).toBe('unpublished');
    expect((closed.body as PageBody).page.greeting).toBe('Тёплые слова для Елены');

    expect((await publicPageApi(page.slug)).status).toBe(404);
    expect((await publicWishesApi(page.slug)).status).toBe(404);
    const lateWish = await createWishApi(
      jsonRequest(`/api/public/${page.slug}/wishes`, { authorName: 'Поздно', text: 'Уже нельзя' }),
      page.slug,
    );
    expect(lateWish.status).toBe(404);

    const kept = await listWishesApi(jsonRequest(`/api/pages/${page.id}/wishes`, {}, owner.cookie, 'GET'), page.id);
    expect((kept.body as WishBody).wishes).toHaveLength(2);
    const own = await getPageApi(jsonRequest(`/api/pages/${page.id}`, {}, owner.cookie, 'GET'), page.id);
    expect((own.body as PageBody).page.greeting).toBe('Тёплые слова для Елены');
  });

  it('не затирает текст, если обложка не подходит', async () => {
    const owner = await register('cover@example.com', 'Ника');
    const image = await jpeg(800, 500);
    const created = await createPageApi(
      formRequest(
        '/api/pages',
        {
          occasion: 'birthday',
          recipientName: 'Артём',
          title: 'С днём рождения',
          greeting: 'Исходный текст',
        },
        { name: 'cover.jpg', type: 'image/jpeg', bytes: image },
        owner.cookie,
      ),
    );
    const page = (created.body as PageBody).page;

    const broken = await updatePageApi(
      formRequest(
        `/api/pages/${page.id}`,
        {
          occasion: 'birthday',
          recipientName: 'Артём',
          title: 'С днём рождения',
          greeting: 'Этот текст ещё не сохранён',
        },
        { name: 'photo.jpg', type: 'image/jpeg', bytes: Buffer.from('это не картинка') },
        owner.cookie,
        'PUT',
      ),
      page.id,
    );
    expect(broken.status).toBe(400);
    expect((broken.body as { error: string }).error).toBe(COVER_BROKEN);

    const stored = await prisma.page.findUnique({ where: { id: page.id } });
    expect(stored?.greeting).toBe('Исходный текст');
  });

  it('не публикует страницу без обложки и без обязательных полей', async () => {
    const owner = await register('empty@example.com', 'Лена');
    const missing = await createPageApi(
      formRequest(
        '/api/pages',
        { occasion: 'party', recipientName: '', title: '', greeting: '' },
        null,
        owner.cookie,
      ),
    );
    expect(missing.status).toBe(400);

    const draft = await createPageApi(
      formRequest(
        '/api/pages',
        {
          occasion: 'celebration',
          recipientName: 'Ира',
          title: 'Ура',
          greeting: 'Пока без обложки',
        },
        null,
        owner.cookie,
      ),
    );
    expect(draft.status).toBe(201);
    const page = (draft.body as PageBody).page;
    const publish = await publishPageApi(
      jsonRequest(`/api/pages/${page.id}/publish`, {}, owner.cookie, 'POST'),
      page.id,
    );
    expect(publish.status).toBe(400);
    expect((await publicPageApi(page.slug)).status).toBe(404);
  });
});

describe('обработка обложки', () => {
  it('ужимает широкое фото в WebP не шире 1600', async () => {
    const bytes = await jpeg(2200, 1200);
    const set = await processCover(bytes, { name: 'big.jpg', type: 'image/jpeg' }, 'aa11bb22cc33');
    expect(Math.max(...set.widths)).toBeLessThanOrEqual(1600);
    const largest = set.widths[set.widths.length - 1];
    const file = path.join(testCoversDir, `${set.base}-${largest}.webp`);
    const head = fs.readFileSync(file).subarray(0, 12);
    expect(head.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(head.subarray(8, 12).toString('ascii')).toBe('WEBP');
    const meta = await sharp(file).metadata();
    expect(meta.width).toBeLessThanOrEqual(1600);
    expect(meta.format).toBe('webp');
  });

  it('отклоняет пустышку и файл больше 5 МБ', async () => {
    await expect(
      processCover(Buffer.from('hello'), { name: 'a.jpg', type: 'image/jpeg' }, 'aa11bb22cc33'),
    ).rejects.toBeInstanceOf(ServiceError);
    const huge = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(MAX_COVER_BYTES)]);
    await expect(processCover(huge, { name: 'a.jpg', type: 'image/jpeg' }, 'aa11bb22cc33')).rejects.toMatchObject({
      status: 400,
    });
  });
});

async function register(email: string, name: string) {
  const result = await registerApi(
    jsonRequest('/api/auth/register', { name, email, password: 'Demo12345' }),
  );
  expect(result.status).toBe(201);
  return { cookie: `session=${result.sessionId}`, result };
}

function jsonRequest(url: string, body: unknown, cookie?: string, method = 'POST'): Request {
  return new Request(`http://127.0.0.1${url}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}

function formRequest(
  url: string,
  fields: Record<string, string>,
  file: { name: string; type: string; bytes: Buffer } | null,
  cookie?: string,
  method = 'POST',
): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  if (file) {
    form.set('cover', new File([new Uint8Array(file.bytes)], file.name, { type: file.type }));
  }
  return new Request(`http://127.0.0.1${url}`, {
    method,
    headers: cookie ? { cookie } : {},
    body: form,
  });
}

async function jpeg(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 150, g: 52, b: 64 } },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
}

describe('страницы без регистрации', () => {
  const fields = { occasion: 'wedding', title: 'Вместе', recipientName: 'Аня', greeting: 'С праздником!' };
  const draft = (cookie?: string) => createPageApi(formRequest('/api/pages', fields, null, cookie));
  const read = (id: string, cookie?: string) => getPageApi(jsonRequest('/api/pages/' + id, {}, cookie, 'GET'), id);

  it('не оставляет пустых владельцев или сессий при ошибке', async () => {
    const bad = await createPageApi(formRequest('/api/pages', { ...fields, title: '' }, null));
    expect(bad.status).toBe(400);
    expect(bad.guestSessionId).toBeUndefined();
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.session.count()).toBe(0);
  });

  it('разделяет кабинеты гостей, сохраняет несколько страниц и закрывает доступ по истечении срока', async () => {
    const first = await draft();
    const id = (first.body as PageBody).page.id;
    expect(first.guestSessionId).toMatch(/^[a-f0-9]{48}$/);
    expect(JSON.stringify(first.body)).not.toContain(first.guestSessionId);
    const cookie = 'guest_session=' + first.guestSessionId;
    const second = await draft(cookie);
    expect(second.guestSessionId).toBeUndefined();
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.page.count()).toBe(2);
    const stranger = 'guest_session=' + (await draft()).guestSessionId;
    expect((await read(id, cookie)).status).toBe(200);
    expect((await read(id)).status).toBe(401);
    expect((await read(id, stranger)).status).toBe(403);
    expect((await updatePageApi(formRequest('/api/pages/' + id, fields, null, stranger, 'PUT'), id)).status).toBe(403);
    expect((await publishPageApi(jsonRequest('/api/pages/' + id + '/publish', {}, stranger), id)).status).toBe(403);
    expect((await listWishesApi(jsonRequest('/api/pages/' + id + '/wishes', {}, stranger, 'GET'), id)).status).toBe(403);
    await prisma.session.update({ where: { id: first.guestSessionId }, data: { expiresAt: new Date(0) } });
    expect((await read(id, cookie)).status).toBe(401);
  });

  it('при входе переносит страницы только по выбору владельца и отзывает старый доступ', async () => {
    const email = 'real@example.com';
    const account = await register(email, 'Маша');
    const first = await draft();
    const page = (first.body as PageBody).page;
    const cookie = 'guest_session=' + first.guestSessionId;
    const second = await draft(cookie);
    const data = { email, password: 'Demo12345' };
    const login = (values: object) => loginApi(jsonRequest('/api/auth/login', values, cookie));
    expect((await login({ ...data, transferPages: true, password: 'wrong' })).status).toBe(401);
    expect((await login(data)).status).toBe(200);
    expect((await read(page.id, account.cookie)).status).toBe(403);
    expect((await read(page.id, cookie)).status).toBe(200);
    const moved = await login({ ...data, transferPages: true });
    expect(moved.clearGuest).toBe(true);
    expect((await read(page.id, cookie)).status).toBe(401);
    expect(((await read(page.id, account.cookie)).body as PageBody).page.slug).toBe(page.slug);
    expect((await read((second.body as PageBody).page.id, account.cookie)).status).toBe(200);
    expect((await login({ ...data, transferPages: true })).status).toBe(409);
  });
});
