import { isOccasion, type OccasionId } from './occasions';

export const MAX_COVER_BYTES = 5 * 1024 * 1024;

export const COVER_TOO_BIG =
  'Файл больше 5 МБ. Выберите изображение меньшего размера.';
export const COVER_TYPE = 'Нужен файл JPEG, PNG или WebP.';
export const COVER_BROKEN = 'Файл повреждён или не является изображением.';
export const COVER_REQUIRED = 'Добавьте обложку перед публикацией.';

export type PageInput = {
  occasion: OccasionId;
  recipientName: string;
  title: string;
  greeting: string;
};

export type WishInput = {
  authorName: string;
  text: string;
};

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
};

export type FieldFailure = { ok: false; field: string; error: string };
export type FieldSuccess<T> = { ok: true; value: T };

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function validatePageInput(input: {
  occasion: string;
  recipientName: string;
  title: string;
  greeting: string;
}): FieldSuccess<PageInput> | FieldFailure {
  const occasion = input.occasion.trim();
  if (!isOccasion(occasion)) {
    return { ok: false, field: 'occasion', error: 'Выберите повод.' };
  }
  const recipientName = collapse(input.recipientName);
  if (!recipientName) {
    return { ok: false, field: 'recipientName', error: 'Укажите имя получателя.' };
  }
  if (recipientName.length > 60) {
    return { ok: false, field: 'recipientName', error: 'Имя получателя длиннее 60 символов.' };
  }
  const title = collapse(input.title);
  if (!title) {
    return { ok: false, field: 'title', error: 'Добавьте заголовок.' };
  }
  if (title.length > 120) {
    return { ok: false, field: 'title', error: 'Заголовок длиннее 120 символов.' };
  }
  const greeting = input.greeting.trim();
  if (!greeting) {
    return { ok: false, field: 'greeting', error: 'Напишите текст поздравления.' };
  }
  if (greeting.length > 4000) {
    return { ok: false, field: 'greeting', error: 'Текст длиннее 4000 символов.' };
  }
  return { ok: true, value: { occasion, recipientName, title, greeting } };
}

export function validateWishInput(input: {
  authorName: string;
  text: string;
}): FieldSuccess<WishInput> | FieldFailure {
  const authorName = collapse(input.authorName);
  if (!authorName) {
    return { ok: false, field: 'authorName', error: 'Укажите имя.' };
  }
  if (authorName.length > 60) {
    return { ok: false, field: 'authorName', error: 'Имя длиннее 60 символов.' };
  }
  const text = input.text.trim();
  if (!text) {
    return { ok: false, field: 'text', error: 'Напишите текст пожелания.' };
  }
  if (text.length > 1000) {
    return { ok: false, field: 'text', error: 'Пожелание длиннее 1000 символов.' };
  }
  return { ok: true, value: { authorName, text } };
}

export function validateRegisterInput(input: {
  name: string;
  email: string;
  password: string;
}): FieldSuccess<RegisterInput> | FieldFailure {
  const name = collapse(input.name);
  if (!name) {
    return { ok: false, field: 'name', error: 'Укажите имя.' };
  }
  if (name.length > 80) {
    return { ok: false, field: 'name', error: 'Имя длиннее 80 символов.' };
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
    return { ok: false, field: 'email', error: 'Некорректный email.' };
  }
  if (input.password.length < 8) {
    return { ok: false, field: 'password', error: 'Пароль должен быть не короче 8 символов.' };
  }
  if (input.password.length > 72) {
    return { ok: false, field: 'password', error: 'Пароль слишком длинный.' };
  }
  return { ok: true, value: { name, email, password: input.password } };
}

/**
 * Проверка, которую можно сделать в браузере до отправки.
 * Сервер всё равно смотрит байты файла: тип из браузера легко подделать.
 */
export function validateCoverFile(file: { size: number; type: string; name: string }): string | null {
  if (file.size <= 0) return 'Выберите файл обложки.';
  if (file.size > MAX_COVER_BYTES) return COVER_TOO_BIG;
  const typeOk = IMAGE_TYPES.has(file.type);
  const extOk = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!typeOk && !extOk) return COVER_TYPE;
  return null;
}

function collapse(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}
