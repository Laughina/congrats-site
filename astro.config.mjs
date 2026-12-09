import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Сайт целиком серверный: страницы собираются на каждый запрос,
// чтобы черновик нельзя было отдать из заранее собранного HTML.
export default defineConfig({
  output: 'server',
  // Панель отладки Astro на защите только мешает показу.
  devToolbar: { enabled: false },
  prefetch: {
    defaultStrategy: 'hover',
    prefetchAll: true,
  },
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    ssr: {
      external: ['sharp', '@prisma/client'],
    },
    optimizeDeps: {
      exclude: ['sharp', '@prisma/client'],
    },
  },
  server: {
    port: 4321,
  },
});
