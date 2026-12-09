import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ServiceError } from './errors';
import {
  COVER_BROKEN,
  COVER_TOO_BIG,
  COVER_TYPE,
  MAX_COVER_BYTES,
} from '../shared/validate';

/**
 * Обложка перекодируется на сервере.
 * Гостю отдаются несколько WebP фиксированной ширины, а не исходный файл:
 * большой JPEG с телефона не должен тормозить открытие страницы.
 */
export const coversDir = process.env.COVERS_DIR
  ? path.resolve(process.env.COVERS_DIR)
  : path.join(process.cwd(), 'data', 'covers');

const SLOT_WIDTHS = [480, 960, 1600];

export function ensureCoverDir(): void {
  fs.mkdirSync(coversDir, { recursive: true });
}

export type CoverSet = {
  base: string;
  widths: number[];
};

export function planWidths(sourceWidth: number): number[] {
  const widths = SLOT_WIDTHS.filter((width) => width <= sourceWidth);
  const cap = Math.min(sourceWidth, 1600);
  if (!widths.includes(cap)) widths.push(cap);
  return widths;
}

export function sniffImage(bytes: Buffer): 'jpeg' | 'png' | 'webp' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

export async function processCover(
  bytes: Buffer,
  meta: { type: string; name: string },
  pageId: string,
): Promise<CoverSet> {
  if (bytes.length > MAX_COVER_BYTES) {
    throw new ServiceError(400, COVER_TOO_BIG, 'cover');
  }
  if (!sniffImage(bytes)) {
    const looksNamed = /\.(jpe?g|png|webp)$/i.test(meta.name) || meta.type.startsWith('image/');
    throw new ServiceError(400, looksNamed ? COVER_BROKEN : COVER_TYPE, 'cover');
  }

  ensureCoverDir();
  let sourceWidth = 0;
  try {
    const info = await sharp(bytes, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate()
      .metadata();
    sourceWidth = info.width ?? 0;
    if (!sourceWidth || !info.height) {
      throw new Error('empty');
    }
    if (sourceWidth > 8000 || info.height > 8000) {
      throw new ServiceError(
        400,
        'Изображение слишком большое по сторонам. Уменьшите его и попробуйте снова.',
        'cover',
      );
    }
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw new ServiceError(400, COVER_BROKEN, 'cover');
  }

  const widths = planWidths(sourceWidth);
  const base = `${pageId}-${Date.now().toString(36)}`;
  const written: string[] = [];
  try {
    for (const width of widths) {
      const dest = path.join(coversDir, coverFileName(base, width));
      await sharp(bytes, { failOn: 'error', limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 76 })
        .toFile(dest);
      written.push(dest);
    }
  } catch (error) {
    for (const file of written) fs.rmSync(file, { force: true });
    if (error instanceof ServiceError) throw error;
    throw new ServiceError(400, 'Не удалось обработать изображение. Выберите другой файл.', 'cover');
  }

  return { base, widths };
}

export function deleteCover(base: string | null | undefined): void {
  if (!base || !/^[a-f0-9]+-[a-z0-9]+$/.test(base)) return;
  if (!fs.existsSync(coversDir)) return;
  for (const name of fs.readdirSync(coversDir)) {
    if (name.startsWith(`${base}-`) && name.endsWith('.webp')) {
      fs.rmSync(path.join(coversDir, name), { force: true });
    }
  }
}

export function coverFileName(base: string, width: number): string {
  return `${base}-${width}.webp`;
}

export function coverUrls(base: string | null, widthsCsv: string | null): {
  url: string | null;
  srcSet: string | null;
} {
  if (!base || !widthsCsv) return { url: null, srcSet: null };
  const widths = widthsCsv
    .split(',')
    .map((part) => Number(part))
    .filter((width) => Number.isInteger(width) && width > 0 && width <= 1600);
  if (widths.length === 0) return { url: null, srcSet: null };
  const largest = widths[widths.length - 1] ?? widths[0];
  return {
    url: `/media/covers/${coverFileName(base, largest)}`,
    srcSet: widths.map((width) => `/media/covers/${coverFileName(base, width)} ${width}w`).join(', '),
  };
}

/** Отдаём только свои WebP из папки обложек. Имя из адреса проверяется по шаблону. */
export function resolveCoverPath(name: string): string | null {
  if (!/^[a-f0-9]+-[a-z0-9]+-\d+\.webp$/.test(name)) return null;
  const full = path.resolve(coversDir, name);
  const root = path.resolve(coversDir);
  if (!full.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(full)) return null;
  return full;
}

export function coverResponse(name: string): Response {
  const file = resolveCoverPath(name);
  if (!file) {
    return new Response('Не найдено', { status: 404 });
  }
  const bytes = fs.readFileSync(file);
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
