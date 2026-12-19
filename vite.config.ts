import { fileURLToPath, URL } from 'node:url'
import { crx } from '@crxjs/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import manifest from './manifest.config.ts'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), crx({ manifest })],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./supabase/functions/_shared', import.meta.url)),
    },
  },
  build: {
    target: 'esnext',
    // The browser-test build (extra host permission, tab override) never lands in dist/.
    outDir: mode === 'e2e' ? 'dist-e2e' : 'dist',
    rollupOptions: {
      // Extension pages that the manifest doesn't name (it lists the popup and side panel).
      input: { privacy: 'src/app/privacy/index.html' },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // Lets the extension's pages load modules from the dev server.
    cors: { origin: [/chrome-extension:\/\//] },
  },
}))
