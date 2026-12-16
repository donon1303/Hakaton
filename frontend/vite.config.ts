import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  cacheDir: mode === 'test' ? 'node_modules/.vite-test' : 'node_modules/.vite',
  base: './',
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    // Keep the backend behind the same local origin in development.
    proxy: mode === 'development' ? { '/api': 'http://127.0.0.1:8000' } : undefined
  },
}));
