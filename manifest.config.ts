import { defineManifest } from '@crxjs/vite-plugin'
import { loadEnv } from 'vite'
import pkg from './package.json' with { type: 'json' }
import { OPTIONAL_HOST_PERMISSIONS } from './src/services/permissions.ts'

/**
 * The extension pages' content security policy. Scripts come only from the extension itself, plugins
 * are blocked, and network requests may go only to the extension's own files and, when one is
 * configured, the ApplyWise backend. This is a second safety net: no code asks for anything else.
 */
export function extensionPagesCsp(backendUrl: string | undefined): string {
  const connect = ["'self'"]
  if (backendUrl?.trim()) {
    const backend = new URL(backendUrl.trim())
    if (backend.protocol !== 'https:') throw new Error('VITE_SUPABASE_URL must be an https address')
    connect.push(backend.origin)
  }
  return `script-src 'self'; object-src 'none'; base-uri 'none'; connect-src ${connect.join(' ')}`
}

export default defineManifest(({ mode, command }) => ({
  manifest_version: 3,
  name: 'ApplyWise',
  version: pkg.version,
  description: 'Know before you apply. Evidence-backed job requirements, sponsorship language, and application checklists.',
  icons: {
    16: 'icons/icon-16.png',
    32: 'icons/icon-32.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  action: {
    default_title: 'ApplyWise',
    default_popup: 'src/app/popup/index.html',
    default_icon: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' },
  },
  side_panel: {
    default_path: 'src/app/sidepanel/index.html',
  },
  background: {
    // Not index.ts: the content script is index.ts too, and CRXJS then loaded the wrong one here.
    service_worker: 'src/app/background/service-worker.ts',
    type: 'module',
  },
  // activeTab grants temporary access to the current tab only after the user
  // clicks the toolbar icon, so no site access is requested at install time.
  permissions: ['storage', 'sidePanel', 'activeTab', 'scripting'],
  // Requested at runtime, per platform, only if the user wants rescans
  // without clicking the toolbar icon each time.
  optional_host_permissions: OPTIONAL_HOST_PERMISSIONS,
  // Browser tests can't click the toolbar icon to grant activeTab, so the
  // e2e build (only) gets site access up front.
  ...(mode === 'e2e' ? { host_permissions: ['<all_urls>'] } : {}),
  // Built extensions only: the dev server needs its own connections for live reloading.
  ...(command === 'build'
    ? { content_security_policy: { extension_pages: extensionPagesCsp(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL) } }
    : {}),
  minimum_chrome_version: '116',
}))
