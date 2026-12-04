import { defineConfig } from '@playwright/test';
import { localWorkspaceKey } from './src/data/useLocalWorkspace';

const baseURL = 'http://127.0.0.1:42751';

export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 45_000,
  webServer: {
    command: 'npm run dev:web -- --port 42751 --strictPort --mode test --bypass-lock',
    url: 'http://127.0.0.1:42751', reuseExistingServer: false,
  },
  use: {
    baseURL,
    // The existing feature tests begin inside the demo. Onboarding starts with a clean profile.
    storageState: { cookies: [], origins: [{ origin: baseURL, localStorage: [
      { name: localWorkspaceKey, value: JSON.stringify({ profiles: [], drafts: [], session: { mode: 'demo' } }) }
    ] }] },
    launchOptions: { chromiumSandbox: true },
    screenshot: 'only-on-failure', viewport: { width: 1280, height: 800 }
  }
});
