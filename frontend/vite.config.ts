import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  cacheDir: mode === 'test' ? 'node_modules/.vite-test' : 'node_modules/.vite',
  base: './',
  server: { host: '127.0.0.1' },
}));
