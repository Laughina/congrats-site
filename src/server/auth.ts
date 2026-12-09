import { prisma } from './db';
import { ServiceError } from './errors';
import { createId } from './ids';
import { hashPassword, verifyPassword } from './password';
import { validateRegisterInput } from '../shared/validate';

export type PublicUser = {
  id: string;
  email: string;
  name: string;
};

const SESSION_DAYS = 14;

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: PublicUser; sessionId: string }> {
  const parsed = validateRegisterInput(input);
  if (!parsed.ok) throw new ServiceError(400, parsed.error, parsed.field);

  const existing = await prisma.user.findUnique({ where: { email: parsed.value.email } });
  if (existing) {
    throw new ServiceError(409, 'Такой email уже зарегистрирован.', 'email');
  }

  const user = await prisma.user.create({
    data: {
      id: createId(),
      email: parsed.value.email,
      name: parsed.value.name,
      passwordHash: await hashPassword(parsed.value.password),
    },
    select: { id: true, email: true, name: true },
  });
  const sessionId = await createSession(user.id);
  return { user, sessionId };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: PublicUser; sessionId: string }> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const user = await prisma.user.findUnique({ where: { email } });

  // Одинаковый ответ, если email неизвестен и если пароль неверный:
  // так нельзя узнать, кто уже зарегистрирован.
  const valid = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!user || !valid) {
    throw new ServiceError(401, 'Неверный email или пароль.');
  }

  const sessionId = await createSession(user.id);
  return {
    user: { id: user.id, email: user.email, name: user.name },
    sessionId,
  };
}

export async function createSession(userId: string): Promise<string> {
  const id = createId() + createId();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({ data: { id, userId, expiresAt } });
  return id;
}

export async function destroySession(sessionId: string | undefined): Promise<void> {
  if (!sessionId) return;
  await prisma.session.deleteMany({ where: { id: sessionId } });
}

export async function getUserBySession(sessionId: string | undefined | null): Promise<PublicUser | null> {
  if (!sessionId) return null;
  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    include: { user: { select: { id: true, email: true, name: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  return session.user;
}

export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;
