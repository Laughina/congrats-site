import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { ServiceError } from './errors';
import { createId } from './ids';
import { hashPassword, verifyPassword } from './password';
import { validateRegisterInput } from '../shared/validate';
import { GUEST_DAYS } from '../shared/guest';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
};

const DAY = 24 * 60 * 60;
export const SESSION_MAX_AGE = 14 * DAY;
export const GUEST_MAX_AGE = GUEST_DAYS * DAY;
const publicFields = { id: true, email: true, name: true } as const;

function sessionData(maxAge: number) {
  return { id: createId() + createId(), expiresAt: new Date(Date.now() + maxAge * 1000) };
}

// Технический владелец без учётных данных. Идентификатор без @ не может
// совпасть с адресом зарегистрированного организатора.
export function guestOwner() {
  const id = createId();
  const session = sessionData(GUEST_MAX_AGE);
  return {
    id,
    email: `guest:${id}`,
    name: 'Гость',
    passwordHash: '',
    sessions: { create: session },
  };
}

export function isGuest(user: PublicUser | null): boolean {
  return !!user && user.email === `guest:${user.id}`;
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}, transferSession?: string) {
  const parsed = validateRegisterInput(input);
  if (!parsed.ok) throw new ServiceError(400, parsed.error, parsed.field);

  const existing = await prisma.user.findUnique({ where: { email: parsed.value.email } });
  if (existing) {
    throw new ServiceError(409, 'Такой email уже зарегистрирован.', 'email');
  }

  const passwordHash = await hashPassword(parsed.value.password);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { id: createId(), email: parsed.value.email, name: parsed.value.name, passwordHash },
      select: publicFields,
    });
    return startAccountSession(tx, user, transferSession);
  });
}

export async function loginUser(input: {
  email: string;
  password: string;
}, transferSession?: string) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  const valid = user && !isGuest(user) && await verifyPassword(input.password, user.passwordHash);
  if (!user || !valid) {
    throw new ServiceError(401, 'Неверный email или пароль.');
  }

  return prisma.$transaction((tx) => startAccountSession(tx, {
    id: user.id, email: user.email, name: user.name,
  }, transferSession));
}

// Перенос возможен только по действующей гостевой сессии из cookie.
// Публичная ссылка и идентификаторы из формы не дают права на перенос.
async function startAccountSession(tx: Prisma.TransactionClient, user: PublicUser, transferSession?: string) {
  if (transferSession !== undefined) {
    if (user.email === 'organizer@example.com') {
      throw new ServiceError(400, 'Не переносите личные страницы в общий демо-кабинет. Снимите отметку о переносе.');
    }
    const source = await tx.session.findUnique({
      where: { id: transferSession },
      include: { user: { select: publicFields } },
    });
    if (!source || source.expiresAt <= new Date() || !isGuest(source.user)) {
      throw new ServiceError(409, 'Гостевой доступ закончился. Обновите страницу и проверьте кабинет.');
    }
    await tx.page.updateMany({ where: { ownerId: source.userId }, data: { ownerId: user.id } });
    // После переноса все сессии прежнего владельца отзываются каскадно.
    await tx.user.delete({ where: { id: source.userId } });
  }
  const session = await tx.session.create({ data: { ...sessionData(SESSION_MAX_AGE), userId: user.id } });
  return { user, sessionId: session.id };
}

export async function destroySession(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

export async function getUserBySession(sessionId: string | undefined | null): Promise<PublicUser | null> {
  if (!sessionId) return null;
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { user: { select: publicFields } },
  });
  if (!session) return null;
  if (session.expiresAt <= new Date()) {
    await destroySession(session.id);
    return null;
  }
  return session.user;
}

export async function getOrganizer(sessionId?: string, guestSessionId?: string) {
  const account = await getUserBySession(sessionId);
  if (account && !isGuest(account)) return account;
  const guest = await getUserBySession(guestSessionId);
  return isGuest(guest) ? guest : null;
}
