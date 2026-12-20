// Makes the README demo, docs/images/demo.gif and demo.mp4, from the real extension on a
// synthetic posting. Usage: npm run demo:video (needs ffmpeg on the PATH).
//
// Like npm run store:assets, it loads a build without a backend but with site access,
// in dist-store/, which never goes to the store.
import { execSync } from 'node:child_process'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const run = (command, env = {}) => execSync(command, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })

run('npx vite build --mode e2e --outDir dist-store', { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' })
run('npx playwright test -c playwright.store.config.ts store/demo.spec.ts', { APPLYWISE_EXTENSION_DIR: 'dist-store' })
