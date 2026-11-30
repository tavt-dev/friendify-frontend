import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', workers: 1, timeout: 45000,
  use: { baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173', headless: true, trace: 'retain-on-failure' },
  webServer: { command: process.env.PLAYWRIGHT_PREVIEW ? 'npm run preview -- --host 127.0.0.1' : 'npm run dev -- --host 127.0.0.1', url: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173', reuseExistingServer: true },
});
