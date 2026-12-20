// Makes the Chrome Web Store images in store/: five 1280x800 screenshots and the
// 440x280 promo tile. Usage: npm run store:assets
//
// The images come from the real extension, built like the store version (no
// backend, so no AI features) but with site access, because automated browsers
// can't click the toolbar icon. That build goes to dist-store/, never to the store.
import { execSync } from 'node:child_process'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const run = (command, env = {}) => execSync(command, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })

run('npx vite build --mode e2e --outDir dist-store', { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' })
run('npx playwright test -c playwright.store.config.ts store/capture.spec.ts', { APPLYWISE_EXTENSION_DIR: 'dist-store' })
