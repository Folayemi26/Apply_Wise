import { defineConfig } from '@playwright/test'

// Makes the Chrome Web Store images. Run it with `npm run store:assets`, which
// builds the extension it loads first. Not part of `npm run check`.
export default defineConfig({
  testDir: './store',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
})
