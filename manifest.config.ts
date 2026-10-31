import { defineManifest } from '@crxjs/vite-plugin'
import pkg from './package.json' with { type: 'json' }
import { OPTIONAL_HOST_PERMISSIONS } from './src/services/permissions.ts'

export default defineManifest(({ mode }) => ({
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
    service_worker: 'src/app/background/index.ts',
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
  minimum_chrome_version: '116',
}))
