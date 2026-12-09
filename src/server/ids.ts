import { randomBytes } from 'node:crypto';

export function createId(): string {
  return randomBytes(12).toString('hex');
}

/** 18 случайных байт. Такую ссылку нельзя угадать перебором. */
export function createSlug(): string {
  return randomBytes(18).toString('base64url');
}
