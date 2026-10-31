import { describe, expect, it } from 'vitest'
import manifestConfig from '../manifest.config'

type ManifestFn = (env: { mode: string; command: string }) => chrome.runtime.ManifestV3

describe('production manifest', () => {
  const manifest = (manifestConfig as unknown as ManifestFn)({ mode: 'production', command: 'build' })

  it('requests no site access at install time', () => {
    expect(manifest.permissions).toEqual(['storage', 'sidePanel', 'activeTab', 'scripting'])
    expect(manifest.host_permissions).toBeUndefined()
    expect(manifest.content_scripts).toBeUndefined()
  })

  it('offers optional access only for supported job platforms', () => {
    expect(manifest.optional_host_permissions).toEqual([
      'https://*.greenhouse.io/*',
      'https://*.lever.co/*',
      'https://*.ashbyhq.com/*',
      'https://*.myworkdayjobs.com/*',
      'https://*.linkedin.com/*',
    ])
  })
})
