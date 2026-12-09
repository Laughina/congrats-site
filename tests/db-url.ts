import path from 'node:path';

const file = path.resolve('data/vitest.db').replace(/\\/g, '/');

export const testDbUrl = `file:${file}`;
export const testCoversDir = path.resolve('data/vitest-covers');
