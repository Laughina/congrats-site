import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const DEMO_EMAIL = 'organizer@example.com';
const DEMO_PASSWORD = 'Demo12345';

test('сценарий защиты: черновик, публикация, модерация, снятие', async ({ browser }) => {
  test.setTimeout(120_000);
  const cover = await writeCover();
  const ownerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();

  await login(owner, DEMO_EMAIL, DEMO_PASSWORD);
  await owner.getByRole('link', { name: 'Новая страница' }).click();
  await owner.locator('[data-hydrated="yes"]').waitFor();
  await owner.locator('input[value="jubilee"]').evaluate((node) => (node as HTMLInputElement).click());
  await expect(owner.locator('input[value="jubilee"]')).toBeChecked();
  await owner.getByLabel('Имя получателя').fill('Елена Тестова');
  await owner.getByLabel('Заголовок').fill('С юбилеем, проверка');
  await owner.getByLabel('Текст поздравления').fill('Пусть этот день будет тёплым.');
  await owner.getByLabel('Обложка').setInputFiles(cover);
  await owner.getByText('Дата события и фотогалерея').click();
  await owner.locator('input[type=datetime-local]').fill('2040-01-01T10:00');
  await owner.getByLabel('Добавить фотографии').setInputFiles([cover, cover]);
  await expect(owner.getByAltText('Предпросмотр обложки')).toBeVisible();

  await owner.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(owner).toHaveURL(/\/cabinet\/[a-f0-9]+/);
  await expect(owner.getByLabel('Заголовок')).toHaveValue('С юбилеем, проверка');
  await owner.reload();
  await expect(owner.getByLabel('Имя получателя')).toHaveValue('Елена Тестова');
  await expect(owner.getByLabel('Текст поздравления')).toHaveValue('Пусть этот день будет тёплым.');
  await expect(owner.getByAltText('Предпросмотр обложки')).toBeVisible();

  const link = await owner.getByTestId('public-link').inputValue();
  const draft = await guest.goto(link);
  expect(draft?.status()).toBe(404);
  await expect(guest.getByRole('heading', { name: 'Страница не найдена' })).toBeVisible();

  await owner.getByRole('button', { name: 'Опубликовать' }).click();
  await expect(owner.getByTestId('page-status')).toHaveText('Опубликована');

  await expect(owner.getByRole('button', { name: 'Сохранить изменения' })).toBeVisible();
  await expect(owner.getByRole('button', { name: 'Сохранить черновик' })).toHaveCount(0);

  const opened = await guest.goto(link);
  expect(opened?.status()).toBe(200);
  await expect(guest.getByRole('heading', { name: 'С юбилеем, проверка' })).toBeVisible();
  await expect(guest.getByText('Пусть этот день будет тёплым.')).toBeVisible();

  await expect(guest.getByRole('timer')).toContainText('До события');
  await guest.getByRole('button',{name:'Фотография 1'}).click();
  await guest.getByLabel('Следующая фотография').click();
  await expect(guest.getByRole('dialog')).toContainText('2 / 2');
  await guest.getByRole('button',{name:'Закрыть',exact:true}).click();
  await guest.getByText('Включить музыку').click();
  await guest.getByText('Выключить музыку').click();
  await leaveWish(guest, 'Ольга', 'Счастья и ясного неба');
  await leaveWish(guest, 'Игорь', 'Это пожелание нужно скрыть');
  await guest.reload();
  await expect(guest.locator('main').getByText('Счастья и ясного неба')).toHaveCount(0);
  await expect(guest.locator('main').getByText('Это пожелание нужно скрыть')).toHaveCount(0);

  await owner.getByRole('link', { name: /Пожелания/ }).click();
  await owner.locator('[data-hydrated="yes"]').waitFor();
  await expect(owner.locator('main').getByRole('article').filter({ hasText: 'Счастья и ясного неба' })).toBeVisible();
  await expect(owner.locator('main').getByRole('article').filter({ hasText: 'Это пожелание нужно скрыть' })).toBeVisible();
  await expect(owner.locator('main').getByText('На модерации').first()).toBeVisible();
  const search = owner.getByRole('searchbox', { name: 'Поиск по пожеланиям' });
  await search.fill('ЯСНОГО НЕБА');
  await expect(owner.getByRole('article')).toHaveCount(1);
  await expect(owner.getByRole('article')).toContainText('Счастья и ясного неба');
  await search.clear();

  await owner
    .getByRole('article')
    .filter({ hasText: 'Счастья и ясного неба' })
    .getByRole('button', { name: 'Одобрить' })
    .click();
  await owner
    .getByRole('article')
    .filter({ hasText: 'Это пожелание нужно скрыть' })
    .getByRole('button', { name: 'Отклонить' })
    .click();

  await guest.reload();
  await expect(guest.locator('main').getByText('Счастья и ясного неба')).toBeVisible();
  await expect(guest.locator('main').getByText('Это пожелание нужно скрыть')).toHaveCount(0);

  await owner.getByRole('link', { name: /К редактору/ }).click();
  await owner.getByRole('button', { name: 'Снять с публикации' }).click();
  await expect(owner.getByTestId('page-status')).toHaveText('Снята с публикации');

  const closed = await guest.reload();
  expect(closed?.status()).toBe(404);

  await owner.getByRole('link', { name: /Пожелания/ }).click();
  await owner.locator('[data-hydrated="yes"]').waitFor();
  await owner.getByRole('button', { name: 'Все' }).click();
  await expect(owner.locator('main').getByRole('article').filter({ hasText: 'Счастья и ясного неба' })).toBeVisible();
  await expect(owner.locator('main').getByRole('article').filter({ hasText: 'Это пожелание нужно скрыть' })).toBeVisible();

  await ownerContext.close();
  await guestContext.close();
});

test('плохой файл не стирает введённый текст', async ({ page }) => {
  await login(page, DEMO_EMAIL, DEMO_PASSWORD);
  await page.getByRole('link', { name: 'Новая страница' }).click();
  await page.locator('[data-hydrated="yes"]').waitFor();
  await page.locator('input[value="birthday"]').evaluate((node) => (node as HTMLInputElement).click());
  await expect(page.locator('input[value="birthday"]')).toBeChecked();
  await page.getByLabel('Имя получателя').fill('Артём');
  await page.getByLabel('Заголовок').fill('Текст должен остаться');
  await page.getByLabel('Текст поздравления').fill('Этот абзац нельзя потерять.');
  await page.getByLabel('Обложка').setInputFiles(path.join(process.cwd(), 'tests/fixtures/not-image.txt'));
  await expect(page.getByTestId('form-error')).toContainText(/JPEG, PNG или WebP/);
  await expect(page.getByLabel('Заголовок')).toHaveValue('Текст должен остаться');
  await expect(page.getByLabel('Текст поздравления')).toHaveValue('Этот абзац нельзя потерять.');
});

test('чужой организатор не открывает чужую страницу', async ({ browser }) => {
  const ownerContext = await browser.newContext();
  const owner = await ownerContext.newPage();
  await login(owner, DEMO_EMAIL, DEMO_PASSWORD);
  const id = await owner.evaluate(async () => {
    const form = new FormData();
    form.set('occasion', 'birthday');
    form.set('recipientName', 'Секрет');
    form.set('title', 'Чужая страница');
    form.set('greeting', 'Только для владельца');
    const response = await fetch('/api/pages', { method: 'POST', body: form });
    const data = (await response.json()) as { page: { id: string } };
    return data.page.id;
  });

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  const email = `guest${Date.now()}@example.com`;
  await other.goto('/register');
  await other.locator('form[data-hydrated="yes"]').waitFor();
  await other.getByLabel('Имя').fill('Чужой');
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Пароль').fill('Demo12345');
  await other.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(other).toHaveURL(/\/cabinet\/?$/);

  const response = await other.goto(`/cabinet/${id}`);
  expect(response?.status()).toBe(403);
  await expect(other.getByRole('heading', { name: 'Нет доступа' })).toBeVisible();
  await ownerContext.close();
  await otherContext.close();
});

test('на узком экране страница не разъезжается и прячет непроверенные пожелания', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await login(page, DEMO_EMAIL, DEMO_PASSWORD);
  const card = page.locator('article.card', { hasText: 'Елена Викторовна' });
  const screen = await card.getByRole('link', { name: 'Праздничный экран' }).getAttribute('href');
  const href = await card.getByRole('link', { name: 'Открыть' }).getAttribute('href');
  expect(href).toBeTruthy();
  await page.setViewportSize({ width: 360, height: 800 });
  await card.getByRole('link', { name: 'Редактировать' }).click();
  await page.locator('[data-hydrated="yes"]').waitFor();
  expect(await page.getByLabel('Заголовок').evaluate((node) => node.clientHeight)).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto(href!);
  await expect(page.locator('main').getByText(/пусть рядом будут любимые люди/i)).toBeVisible();
  await expect(page.locator('main').getByText('Крепкого здоровья')).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  await page.goto(screen!);
  const next = page.getByRole('button', { name: 'Следующее пожелание' });
  await expect(next).toBeDisabled();
  await expect(next).toHaveCSS('width', '44px');
  await expect(page.getByRole('button', { name: 'Предыдущее пожелание' })).toBeVisible();
  await context.close();
});

test('кнопки не перезагружают документ', async ({ page }) => {
  const documents: string[] = [];
  await page.goto('/login');
  page.on('request', (request) => {
    if (request.resourceType() === 'document') documents.push(new URL(request.url()).pathname);
  });
  await page.locator('form[data-hydrated="yes"]').waitFor();
  await page.getByLabel('Email').fill(DEMO_EMAIL);
  await page.getByLabel('Пароль').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/cabinet\/?$/);
  expect(documents, `вход вызвал загрузку документа: ${documents.join(', ')}`).toEqual([]);

  await page.getByRole('link', { name: 'Новая страница' }).click();
  await expect(page).toHaveURL(/\/cabinet\/new/);
  await page.locator('[data-hydrated="yes"]').waitFor();
  expect(documents, `переход вызвал загрузку документа: ${documents.join(', ')}`).toEqual([]);

  await page.locator('input[value="birthday"]').evaluate((node) => (node as HTMLInputElement).click());
  await page.getByLabel('Имя получателя').fill('Проверка');
  await page.getByLabel('Заголовок').fill('Без перезагрузки');
  await page.getByLabel('Текст поздравления').fill('Текст остаётся на месте.');
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(page).toHaveURL(/\/cabinet\/[a-f0-9]+/);
  await expect(page.getByLabel('Заголовок')).toHaveValue('Без перезагрузки');
  expect(documents, `сохранение вызвало загрузку документа: ${documents.join(', ')}`).toEqual([]);
});

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.locator('form[data-hydrated="yes"]').waitFor();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page).toHaveURL(/\/cabinet\/?$/, { timeout: 40_000 });
}

async function leaveWish(page: Page, name: string, text: string) {
  await page.locator('#wish-form[data-hydrated="yes"]').waitFor();
  await page.getByLabel('Ваше имя').fill(name);
  await page.getByLabel('Текст пожелания').fill(text);
  await page.getByRole('button', { name: 'Отправить пожелание' }).click();
  await expect(page.getByTestId('wish-success')).toContainText(/ожидает проверки/i);
  await page.getByRole('button', { name: 'Отправить ещё одно' }).click();
}

async function writeCover(): Promise<string> {
  const file = path.join(os.tmpdir(), `congrats-cover-${process.pid}.jpg`);
  const buffer = await sharp({
    create: { width: 1200, height: 675, channels: 3, background: { r: 74, g: 28, b: 40 } },
  })
    .jpeg()
    .toBuffer();
  fs.writeFileSync(file, buffer);
  return file;
}

test('без регистрации можно выбрать пример, опубликовать страницу и управлять пожеланиями', async ({ page, browser }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.locator('astro-island:not([ssr])').first().waitFor();
  await expect(page.locator('.stationery')).toHaveAttribute('data-theme', 'newyear');
  await page.getByRole('button', { name: 'Следующий повод' }).click();
  await page.getByRole('button', { name: 'Следующий повод' }).click();
  await expect(page.getByRole('heading', { name: 'С днём свадьбы!' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('link', { name: 'Создать страницу' }).click();
  await expect(page).toHaveURL(/cabinet\/new[?]occasion=wedding/);
  await page.locator('#editor[data-hydrated="yes"]').waitFor();
  await expect(page.locator('input[value="wedding"]')).toBeChecked();
  await expect(page.getByLabel('Заголовок')).toHaveValue('С днём свадьбы!');
  await page.getByLabel('Текст поздравления').fill('Мои собственные слова');
  await page.locator('.occasion[data-occasion="jubilee"]').click();
  await expect(page.getByLabel('Заголовок')).toHaveValue('С юбилеем!');
  await expect(page.getByLabel('Текст поздравления')).toHaveValue('Мои собственные слова');
  await page.getByLabel('Имя получателя').fill('Лена');
  await page.getByLabel('Обложка').setInputFiles(await writeCover());
  await page.getByRole('button', { name: 'Опубликовать' }).click();
  await expect(page.getByTestId('page-status')).toHaveText('Опубликована');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const link = await page.getByTestId('public-link').inputValue();
  const editor = page.url();
  const session = (await page.context().cookies()).find((cookie) => cookie.name === 'guest_session');
  expect(session?.httpOnly).toBe(true);
  expect(link).not.toContain(session!.value);
  await page.reload();
  await expect(page.getByLabel('Имя получателя')).toHaveValue('Лена');
  const visitor = await browser.newPage();
  await visitor.goto(link);
  await expect(visitor.getByText('Написать пожелание')).toHaveCount(0);
  await expect(visitor.getByText('Мои собственные слова')).toBeVisible();
  await leaveWish(visitor, 'Оля', 'Желаю добра и радости!');
  await visitor.goto(editor);
  await expect(visitor.getByLabel('Текст поздравления')).toHaveCount(0);
  await page.goto('/cabinet');
  await page.getByRole('link', { name: /Ждут проверки/ }).click();
  await expect(page.locator('article.card')).not.toHaveCount(0);
  await expect(page.locator('article.card:not(:has(.count))')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.getByRole('link', { name: /Пожелания/ }).click();
  await page.locator('[data-hydrated="yes"]').waitFor();
  await page.getByRole('button', { name: 'Одобрить' }).click();
  await expect(page.getByRole('button', { name: 'Одобрить' })).toHaveCount(0);
  await visitor.goto(link);
  await expect(visitor.getByText('Желаю добра и радости!')).toBeVisible();
  await page.goto(editor);
  await page.locator('#editor[data-hydrated="yes"]').waitFor();
  await page.getByRole('button', { name: 'Снять с публикации' }).click();
  await expect(page.getByTestId('page-status')).toHaveText('Снята с публикации');
  expect((await visitor.reload())?.status()).toBe(404);
  await visitor.close();
});

test('гостевую страницу можно привязать к аккаунту и открыть с другого устройства', async ({ page, browser }) => {
  await page.goto('/cabinet/new');
  await page.locator('#editor[data-hydrated="yes"]').waitFor();
  await page.locator('.occasion[data-occasion="birthday"]').click();
  await page.getByLabel('Имя получателя').fill('Ирина');
  await page.getByLabel('Заголовок').fill('С днём рождения, Ирина');
  await page.getByLabel('Текст поздравления').fill('От всего коллектива');
  await page.getByRole('button', { name: 'Сохранить черновик' }).click();
  await expect(page.getByTestId('page-status')).toHaveText('Черновик');
  // Повторный выход из аккаунта в другой вкладке не должен сбрасывать гостевую сессию.
  expect((await page.request.post('/api/auth/logout')).ok()).toBe(true);
  await page.reload();
  await expect(page.getByLabel('Имя получателя')).toHaveValue('Ирина');
  await page.getByRole('link', { name: 'Сохранить доступ в аккаунте' }).click();
  await page.locator('form[data-hydrated="yes"]').waitFor();
  await expect(page.getByRole('checkbox', { name: /Перенести все/ })).toBeChecked();
  const email = 'personal' + Date.now() + '@example.com';
  await page.getByLabel('Имя', { exact: true }).fill('Организатор');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Пароль').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Создать аккаунт' }).click();
  await expect(page.locator('article.card')).toContainText('С днём рождения, Ирина');
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'guest_session')).toBe(false);
  const other = await browser.newPage();
  await login(other, email, DEMO_PASSWORD);
  await other.getByRole('link', { name: 'Редактировать' }).click();
  await expect(other.getByLabel('Текст поздравления')).toHaveValue('От всего коллектива');
  await other.close();
});
