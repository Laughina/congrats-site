import { defineConfig } from 'vitest/config';
import { testCoversDir, testDbUrl } from './tests/db-url.ts';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: './tests/global-setup.ts',
    include: ['tests/server/**/*.test.ts'],
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 20_000,
    env: {
      DATABASE_URL: testDbUrl,
      COVERS_DIR: testCoversDir,
    },
  },
});
