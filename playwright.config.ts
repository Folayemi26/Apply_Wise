import { defineConfig } from '@playwright/test'

// Tests load the production build from dist/, so run `npm run build` first
// (`npm run test:e2e` does both).
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { trace: 'retain-on-failure' },
})
