import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 45_000,
  webServer: {
    command: 'npm run dev:web -- --port 42751 --strictPort --mode test --bypass-lock',
    url: 'http://127.0.0.1:42751', reuseExistingServer: false,
  },
  use: {
    baseURL: 'http://127.0.0.1:42751',
    launchOptions: { chromiumSandbox: true },
    screenshot: 'only-on-failure', viewport: { width: 1280, height: 800 }
  }
});
