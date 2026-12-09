import { PrismaClient } from '@prisma/client';

// В режиме разработки Astro перезагружает модули, и без этого
// открывалось бы слишком много соединений к одному файлу SQLite.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
