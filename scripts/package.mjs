// Builds the Chrome Web Store version of ApplyWise and zips it.
// Usage: npm run package   →   release/applywise-<version>.zip
//
// The store version is local-only: the backend settings are cleared for this
// build whatever .env says, so it has no AI features and talks to no server.
// The build is checked (scripts/release-checks.mjs) before anything is zipped.
import { execSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { releaseProblems } from './release-checks.mjs'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')
const TEXT = /\.(js|mjs|css|html|json|txt|svg)$/

execSync('npm run build', {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
})

const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .sort()
  .map((file) => ({ path: file, text: TEXT.test(file) ? readFileSync(path.join(dist, file), 'utf8') : undefined }))

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const manifest = JSON.parse(readFileSync(path.join(dist, 'manifest.json'), 'utf8'))
const problems = releaseProblems({ manifest, version, files })
if (problems.length) {
  console.error(`\nNot packaged. The build has ${problems.length} problem(s):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

// A fixed date keeps the zip identical from one run to the next in the same folder.
const date = new Date('2026-01-01T00:00:00Z')
const zip = new JSZip()
for (const file of files) zip.file(file.path, readFileSync(path.join(dist, file.path)), { date, createFolders: false })
const out = path.join(root, 'release', `applywise-${version}.zip`)
mkdirSync(path.dirname(out), { recursive: true })
writeFileSync(out, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }))
console.log(`\nPackaged ${files.length} files into ${path.relative(root, out)} (version ${version}, local-only).`)
