import { describe, expect, it } from 'vitest'
import { releaseProblems } from './release-checks.mjs'

const goodManifest = () => ({
  manifest_version: 3,
  name: 'ApplyWise',
  version: '1.0.0',
  icons: { 16: 'icons/icon-16.png', 128: 'icons/icon-128.png' },
  permissions: ['storage', 'sidePanel', 'activeTab', 'scripting'],
  optional_host_permissions: ['https://*.greenhouse.io/*'],
  background: { service_worker: 'service-worker-loader.js', type: 'module' },
  content_security_policy: { extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self'" },
})
const goodFiles = () => [
  { path: 'manifest.json', text: '{}' },
  { path: 'icons/icon-16.png' },
  { path: 'icons/icon-128.png' },
  { path: 'assets/index.js', text: 'console.log("hi")' },
  { path: 'service-worker-loader.js', text: "import './assets/service-worker.ts-B1.js';" },
  { path: 'assets/service-worker.ts-B1.js', text: 'chrome.runtime.onInstalled.addListener(() => {})' },
  { path: 'assets/content.ts-C1.js', text: 'if (!window.__applywiseContentLoaded) { window.__applywiseContentLoaded = true }' },
]
const check = (manifest: object = goodManifest(), files = goodFiles(), version = '1.0.0') =>
  releaseProblems({ manifest, version, files })

describe('releaseProblems', () => {
  it('accepts a clean local-only production build', () => {
    expect(check()).toEqual([])
  })

  it('rejects the test build, which has site access and a backend', () => {
    const manifest = {
      ...goodManifest(),
      host_permissions: ['<all_urls>'],
      content_security_policy: {
        extension_pages: "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' https://applywise-e2e.supabase.co",
      },
    }
    const files = [...goodFiles(), { path: 'assets/env.js', text: 'const url = "https://applywise-e2e.supabase.co"' }]
    const problems = check(manifest, files)
    expect(problems).toHaveLength(3)
    expect(problems[0]).toMatch(/host_permissions: <all_urls>/)
    expect(problems[1]).toMatch(/must not connect to a backend/)
    expect(problems[2]).toBe('backend address in the build: assets/env.js')
  })

  it.each([
    ['a version that differs from package.json', { version: '0.9.0' }, /does not match package.json 1.0.0/],
    ['manifest version 2', { manifest_version: 2 }, /manifest_version must be 3/],
    ['a key field', { key: 'MIIB...' }, /"key" field/],
    ['externally_connectable', { externally_connectable: { matches: ['https://*/*'] } }, /externally_connectable/],
    ['an extra permission', { permissions: ['storage', 'sidePanel', 'activeTab', 'scripting', 'tabs'] }, /expected storage/],
    ['no CSP', { content_security_policy: undefined }, /no content security policy/],
    ['remote scripts', { content_security_policy: { extension_pages: "script-src 'self' https://cdn.example; connect-src 'self'" } }, /script-src must be 'self' only/],
    ['a missing 128px icon', { icons: { 16: 'icons/icon-16.png' } }, /no 128px icon/],
    ['an icon file that is not in the build', { icons: { 16: 'icons/icon-16.png', 128: 'icons/big.png' } }, /icons\/big.png is missing/],
  ])('rejects %s', (_name, change, message) => {
    const problems = check({ ...goodManifest(), ...change })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toMatch(message)
  })

  it('rejects source maps and environment files', () => {
    const files = [...goodFiles(), { path: 'assets/index.js.map', text: '{}' }, { path: '.env', text: 'X=1' }]
    expect(check(undefined, files)).toEqual(['source map in the build: assets/index.js.map', 'environment file in the build: .env'])
  })

  it('rejects a service worker that loads the content script', () => {
    const files = goodFiles().map((file) =>
      file.path === 'service-worker-loader.js' ? { ...file, text: "import './assets/content.ts-C1.js';" } : file,
    )
    expect(check(undefined, files)).toEqual([
      'service worker service-worker-loader.js loads the content script instead of the background script',
    ])
  })

  it('rejects a missing service worker', () => {
    expect(check({ ...goodManifest(), background: undefined })).toEqual(['manifest has no background service worker'])
    const files = goodFiles().filter((file) => file.path !== 'service-worker-loader.js')
    expect(check(undefined, files)).toEqual(['service worker service-worker-loader.js is missing from the build'])
  })
})
