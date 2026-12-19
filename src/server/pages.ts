import type { Page } from '@prisma/client';
import type { guestOwner } from './auth';
import { occasionLabel, isOccasion, type OccasionId } from '../shared/occasions';
import {
  PAGE_STATUS_LABEL,
  WISH_STATUS_LABEL,
  isPageStatus,
  isWishStatus,
  type WishStatus,
} from '../shared/labels';
import type { PageDto, PublicPageDto, WishDto } from '../shared/types';
import { COVER_REQUIRED, validatePageInput, validateWishInput } from '../shared/validate';
import { coverUrls, deleteCover, processCover } from './covers';
import { prisma } from './db';
import { ServiceError } from './errors';
import { createId, createSlug } from './ids';

export type UploadedCover = {
  name: string;
  type: string;
  bytes: Buffer;
};

export type PageFields = {
  occasion: string; recipientName: string; title: string; greeting: string;
  eventAt?: string; photos?: UploadedCover[]; keep?: string[];
};

type Photo = { base:string; widths:number[] };
function photoUrl(photo:Photo) {
  return coverUrls(photo.base,photo.widths.join(',')).url!;
}
function readPhotos(page:Page): Photo[] {
  return JSON.parse(page.gallery);
}

async function prepareExtras(fields:PageFields, added:Photo[], page?:Page) {
  const eventAt = fields.eventAt === undefined ? page?.eventAt : fields.eventAt || null;
  if (eventAt && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(eventAt) || !Number.isFinite(Date.parse(eventAt)))) {
    throw new ServiceError(400,'Проверьте время события.');
  }
  const old = page ? readPhotos(page) : [];
  const keep = old.filter(photo => !fields.keep || fields.keep.includes(photoUrl(photo)));
  if (keep.length + (fields.photos?.length ?? 0) > 6) throw new ServiceError(400,'В галерее может быть до 6 фотографий.');
  for (const file of fields.photos ?? []) added.push(await processCover(file.bytes,file,createId()));
  return { eventAt, gallery: JSON.stringify([...keep,...added]) };
}

type PageRow = Page & { pendingCount?: number };

function toPageDto(page: PageRow): PageDto {
  if (!isPageStatus(page.status) || !isOccasion(page.occasion)) {
    throw new ServiceError(500, 'В базе повреждена страница.');
  }
  const covers = coverUrls(page.coverBase, page.coverWidths);
  return {
    id: page.id,
    slug: page.slug,
    occasion: page.occasion,
    recipientName: page.recipientName,
    title: page.title,
    greeting: page.greeting,
    eventAt: page.eventAt,
    gallery: readPhotos(page).map(photoUrl),
    status: page.status,
    statusLabel: PAGE_STATUS_LABEL[page.status],
    coverUrl: covers.url,
    coverSrcSet: covers.srcSet,
    publicPath: `/p/${page.slug}`,
    screenPath: `/p/${page.slug}/screen`,
    createdAt: page.createdAt.toISOString(),
    updatedAt: page.updatedAt.toISOString(),
    pendingCount: page.pendingCount ?? 0,
  };
}

export function toWishDto(wish: {
  id: string;
  authorName: string;
  text: string;
  status: string;
  createdAt: Date;
}): WishDto {
  if (!isWishStatus(wish.status)) {
    throw new ServiceError(500, 'В базе повреждено пожелание.');
  }
  return {
    id: wish.id,
    authorName: wish.authorName,
    text: wish.text,
    status: wish.status,
    statusLabel: WISH_STATUS_LABEL[wish.status],
    createdAt: wish.createdAt.toISOString(),
  };
}

async function pendingCount(pageId: string): Promise<number> {
  return prisma.wish.count({ where: { pageId, status: 'pending' } });
}

async function withPending(page: Page): Promise<PageDto> {
  return toPageDto({ ...page, pendingCount: await pendingCount(page.id) });
}

/** Чужую страницу не редактируют и не показывают в кабинете. */
export async function requireOwnPage(userId: string, pageId: string): Promise<Page> {
  const page = await prisma.page.findUnique({ where: { id: pageId } });
  if (!page) throw new ServiceError(404, 'Страница не найдена.');
  if (page.ownerId !== userId) throw new ServiceError(403, 'Нет доступа к этой странице.');
  return page;
}

async function uniqueSlug(): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = createSlug();
    const taken = await prisma.page.findUnique({ where: { slug }, select: { id: true } });
    if (!taken) return slug;
  }
  throw new ServiceError(500, 'Не удалось создать ссылку.');
}

export async function listOwnPages(userId: string): Promise<PageDto[]> {
  const pages = await prisma.page.findMany({
    where: { ownerId: userId },
    orderBy: { updatedAt: 'desc' },
    include: {
      _count: { select: { wishes: { where: { status: 'pending' } } } },
    },
  });
  return pages.map((page) => toPageDto({ ...page, pendingCount: page._count.wishes }));
}

export async function getOwnPage(userId: string, pageId: string): Promise<PageDto> {
  const page = await requireOwnPage(userId, pageId);
  return withPending(page);
}

export async function createPage(
  owner: string | ReturnType<typeof guestOwner>,
  fields: PageFields,
  file: UploadedCover | null,
): Promise<PageDto> {
  const parsed = validatePageInput(fields);
  if (!parsed.ok) throw new ServiceError(400, parsed.error, parsed.field);

  const id = createId();
  const slug = await uniqueSlug();
  let cover: { base: string; widths: number[] } | null = null;
  if (file) {
    cover = await processCover(file.bytes, file, id);
  }

  const added: Photo[] = [];
  try {
    const page = await prisma.page.create({
      data: {
        id,
        ...await prepareExtras(fields,added),
        owner: typeof owner === 'string' ? { connect: { id: owner } } : { create: owner },
        slug,
        occasion: parsed.value.occasion,
        recipientName: parsed.value.recipientName,
        title: parsed.value.title,
        greeting: parsed.value.greeting,
        coverBase: cover?.base,
        coverWidths: cover ? cover.widths.join(',') : null,
        status: 'draft',
      },
    });
    return toPageDto(page);
  } catch (error) {
    added.forEach(photo => deleteCover(photo.base));
    if (cover) deleteCover(cover.base);
    throw error;
  }
}

export async function updatePage(
  userId: string,
  pageId: string,
  fields: PageFields,
  file: UploadedCover | null,
): Promise<PageDto> {
  const page = await requireOwnPage(userId, pageId);
  const parsed = validatePageInput(fields);
  if (!parsed.ok) throw new ServiceError(400, parsed.error, parsed.field);

  // Плохой файл не должен затирать уже введённый текст: сначала проверяем обложку.
  let cover: { base: string; widths: number[] } | null = null;
  if (file) {
    cover = await processCover(file.bytes, file, page.id);
  }

  const added: Photo[] = [];
  try {
    const updated = await prisma.page.update({
      where: { id: page.id, gallery:page.gallery },
      data: {
        occasion: parsed.value.occasion,
        recipientName: parsed.value.recipientName,
        title: parsed.value.title,
        greeting: parsed.value.greeting,
        ...await prepareExtras(fields,added,page),
        ...(cover
          ? { coverBase: cover.base, coverWidths: cover.widths.join(',') }
          : {}),
      },
    });
    added.length = 0;
    cover = null;
    const retained = readPhotos(updated);
    for (const photo of readPhotos(page)) {
      if (!retained.some(item => item.base === photo.base)) deleteCover(photo.base);
    }
    if (updated.coverBase && page.coverBase && page.coverBase !== updated.coverBase) {
      deleteCover(page.coverBase);
    }
    return withPending(updated);
  } catch (error) {
    added.forEach(photo => deleteCover(photo.base));
    if (cover) deleteCover(cover.base);
    throw error;
  }
}

export async function publishPage(userId: string, pageId: string): Promise<PageDto> {
  const page = await requireOwnPage(userId, pageId);
  if (!page.coverBase) {
    throw new ServiceError(400, COVER_REQUIRED, 'cover');
  }
  const updated = await prisma.page.update({
    where: { id: page.id },
    data: { status: 'published', publishedAt: new Date() },
  });
  return withPending(updated);
}

export async function unpublishPage(userId: string, pageId: string): Promise<PageDto> {
  const page = await requireOwnPage(userId, pageId);
  // Текст, обложка и пожелания остаются. Меняется только доступ по ссылке.
  const updated = await prisma.page.update({
    where: { id: page.id },
    data: { status: 'unpublished' },
  });
  return withPending(updated);
}

/**
 * Публичная ссылка открывает только опубликованную страницу.
 * Черновик и снятая с публикации для гостя не существуют — это 404,
 * и новые пожелания для них не принимаются.
 */
export async function getPublicPage(slug: string): Promise<PublicPageDto> {
  const page = await prisma.page.findUnique({ where: { slug } });
  if (!page || page.status !== 'published') {
    throw new ServiceError(404, 'Страница не найдена.');
  }
  const wishes = await prisma.wish.findMany({
    where: { pageId: page.id, status: 'approved' },
    orderBy: { createdAt: 'asc' },
  });
  return toPublic(page, wishes);
}

export async function getPublicWishes(slug: string): Promise<WishDto[]> {
  const page = await publishedOrNull(slug);
  if (!page) throw new ServiceError(404, 'Страница не найдена.');
  const wishes = await prisma.wish.findMany({
    where: { pageId: page.id, status: 'approved' },
    orderBy: { createdAt: 'asc' },
  });
  return wishes.map(toWishDto);
}

async function publishedOrNull(slug: string): Promise<Page | null> {
  const page = await prisma.page.findUnique({ where: { slug } });
  if (!page || page.status !== 'published') return null;
  return page;
}

function toPublic(
  page: Page,
  wishes: { id: string; authorName: string; text: string; status: string; createdAt: Date }[],
): PublicPageDto {
  if (!isOccasion(page.occasion)) {
    throw new ServiceError(500, 'В базе повреждена страница.');
  }
  const covers = coverUrls(page.coverBase, page.coverWidths);
  return {
    slug: page.slug,
    occasion: page.occasion as OccasionId,
    occasionLabel: occasionLabel(page.occasion),
    recipientName: page.recipientName,
    title: page.title,
    greeting: page.greeting,
    eventAt: page.eventAt,
    gallery: readPhotos(page).map(photoUrl),
    coverUrl: covers.url,
    coverSrcSet: covers.srcSet,
    screenPath: `/p/${page.slug}/screen`,
    wishes: wishes.map(toWishDto),
  };
}

export async function listWishes(userId: string, pageId: string): Promise<WishDto[]> {
  const page = await requireOwnPage(userId, pageId);
  const wishes = await prisma.wish.findMany({
    where: { pageId: page.id },
    orderBy: { createdAt: 'desc' },
  });
  const rank: Record<WishStatus, number> = { pending: 0, approved: 1, rejected: 2 };
  wishes.sort((a, b) => {
    const left = isWishStatus(a.status) ? rank[a.status] : 9;
    const right = isWishStatus(b.status) ? rank[b.status] : 9;
    if (left !== right) return left - right;
    return b.createdAt.getTime() - a.createdAt.getTime();
  });
  return wishes.map(toWishDto);
}

export async function createGuestWish(
  slug: string,
  input: { authorName: string; text: string },
): Promise<WishDto> {
  const page = await publishedOrNull(slug);
  if (!page) throw new ServiceError(404, 'Страница не найдена.');

  const parsed = validateWishInput(input);
  if (!parsed.ok) throw new ServiceError(400, parsed.error, parsed.field);

  const wish = await prisma.wish.create({
    data: {
      id: createId(),
      pageId: page.id,
      authorName: parsed.value.authorName,
      text: parsed.value.text,
      // Новое пожелание всегда ждёт решения организатора.
      status: 'pending',
    },
  });
  return toWishDto(wish);
}

export async function setWishStatus(
  userId: string,
  wishId: string,
  status: string,
): Promise<WishDto> {
  if (status !== 'approved' && status !== 'rejected') {
    throw new ServiceError(400, 'Можно одобрить или отклонить пожелание.');
  }
  const wish = await prisma.wish.findUnique({
    where: { id: wishId },
    include: { page: true },
  });
  if (!wish) throw new ServiceError(404, 'Пожелание не найдено.');
  if (wish.page.ownerId !== userId) {
    throw new ServiceError(403, 'Нет доступа к этой странице.');
  }
  const updated = await prisma.wish.update({
    where: { id: wish.id },
    data: { status },
  });
  return toWishDto(updated);
}
