import { loginUser, registerUser, getUserBySession, type PublicUser } from './auth';
import { ServiceError } from './errors';
import {
  createGuestWish,
  createPage,
  getOwnPage,
  getPublicPage,
  getPublicWishes,
  listOwnPages,
  listWishes,
  publishPage,
  setWishStatus,
  unpublishPage,
  updatePage,
  type UploadedCover,
} from './pages';

export type ApiResult = {
  status: number;
  body: unknown;
  sessionId?: string;
};

export function fail(error: unknown): ApiResult {
  if (error instanceof ServiceError) {
    return { status: error.status, body: { error: error.message, field: error.field ?? null } };
  }
  console.error(error);
  return { status: 500, body: { error: 'Внутренняя ошибка сервера.' } };
}

export async function userFromRequest(request: Request): Promise<PublicUser | null> {
  const header = request.headers.get('cookie') ?? '';
  const match = /(?:^|;\s*)session=([^;]+)/.exec(header);
  if (!match?.[1]) return null;
  return getUserBySession(decodeURIComponent(match[1]));
}

function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = request.headers.get('host');
  let originHost = '';
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ServiceError(403, 'Запрос отклонён.');
  }
  if (!host || originHost !== host) {
    throw new ServiceError(403, 'Запрос отклонён.');
  }
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return data as Record<string, unknown>;
  } catch {
    return {};
  }
}

function textField(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  return typeof value === 'string' ? value : '';
}

async function readPageForm(request: Request): Promise<{
  fields: { occasion: string; recipientName: string; title: string; greeting: string };
  file: UploadedCover | null;
}> {
  const form = await request.formData();
  const read = (key: string) => {
    const value = form.get(key);
    return typeof value === 'string' ? value : '';
  };
  const cover = form.get('cover');
  let file: UploadedCover | null = null;
  if (cover instanceof File && cover.size > 0) {
    file = {
      name: cover.name,
      type: cover.type,
      bytes: Buffer.from(await cover.arrayBuffer()),
    };
  }
  return {
    fields: {
      occasion: read('occasion'),
      recipientName: read('recipientName'),
      title: read('title'),
      greeting: read('greeting'),
    },
    file,
  };
}

async function requireUser(request: Request): Promise<PublicUser> {
  const user = await userFromRequest(request);
  if (!user) throw new ServiceError(401, 'Войдите, чтобы продолжить.');
  return user;
}

export async function registerApi(request: Request): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const data = await readJson(request);
    const result = await registerUser({
      name: textField(data, 'name'),
      email: textField(data, 'email'),
      password: textField(data, 'password'),
    });
    return { status: 201, body: { user: result.user }, sessionId: result.sessionId };
  } catch (error) {
    return fail(error);
  }
}

export async function loginApi(request: Request): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const data = await readJson(request);
    const result = await loginUser({
      email: textField(data, 'email'),
      password: textField(data, 'password'),
    });
    return { status: 200, body: { user: result.user }, sessionId: result.sessionId };
  } catch (error) {
    return fail(error);
  }
}

export async function listPagesApi(request: Request): Promise<ApiResult> {
  try {
    const user = await requireUser(request);
    const pages = await listOwnPages(user.id);
    return { status: 200, body: { pages } };
  } catch (error) {
    return fail(error);
  }
}

export async function createPageApi(request: Request): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const { fields, file } = await readPageForm(request);
    const page = await createPage(user.id, fields, file);
    return { status: 201, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function getPageApi(request: Request, pageId: string): Promise<ApiResult> {
  try {
    const user = await requireUser(request);
    const page = await getOwnPage(user.id, pageId);
    return { status: 200, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function updatePageApi(request: Request, pageId: string): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const { fields, file } = await readPageForm(request);
    const page = await updatePage(user.id, pageId, fields, file);
    return { status: 200, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function publishPageApi(request: Request, pageId: string): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const page = await publishPage(user.id, pageId);
    return { status: 200, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function unpublishPageApi(request: Request, pageId: string): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const page = await unpublishPage(user.id, pageId);
    return { status: 200, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function listWishesApi(request: Request, pageId: string): Promise<ApiResult> {
  try {
    const user = await requireUser(request);
    const wishes = await listWishes(user.id, pageId);
    return { status: 200, body: { wishes } };
  } catch (error) {
    return fail(error);
  }
}

export async function setWishStatusApi(request: Request, wishId: string): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const user = await requireUser(request);
    const data = await readJson(request);
    const wish = await setWishStatus(user.id, wishId, textField(data, 'status'));
    return { status: 200, body: { wish } };
  } catch (error) {
    return fail(error);
  }
}

export async function publicPageApi(slug: string): Promise<ApiResult> {
  try {
    const page = await getPublicPage(slug);
    return { status: 200, body: { page } };
  } catch (error) {
    return fail(error);
  }
}

export async function publicWishesApi(slug: string): Promise<ApiResult> {
  try {
    const wishes = await getPublicWishes(slug);
    return { status: 200, body: { wishes } };
  } catch (error) {
    return fail(error);
  }
}

export async function createWishApi(request: Request, slug: string): Promise<ApiResult> {
  try {
    assertSameOrigin(request);
    const data = await readJson(request);
    const wish = await createGuestWish(slug, {
      authorName: textField(data, 'authorName'),
      text: textField(data, 'text'),
    });
    return {
      status: 201,
      body: {
        message: 'Спасибо! Пожелание отправлено и ожидает проверки.',
        wish,
      },
    };
  } catch (error) {
    return fail(error);
  }
}
