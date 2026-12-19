import { describe, expect, it } from 'vitest'
import manifestConfig, { extensionPagesCsp } from '../manifest.config'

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

describe('content security policy', () => {
  it('limits scripts to the extension and connections to the extension and its backend', () => {
    expect(extensionPagesCsp(undefined)).toBe("script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self'")
    expect(extensionPagesCsp(' https://abc.supabase.co/ ')).toBe(
      "script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self' https://abc.supabase.co",
    )
    expect(() => extensionPagesCsp('http://abc.supabase.co')).toThrow('https')
  })

  it('is part of every built manifest, never loosened for the dev server only', () => {
    const built = (manifestConfig as unknown as ManifestFn)({ mode: 'production', command: 'build' })
    const csp = (built.content_security_policy as { extension_pages: string }).extension_pages
    expect(csp).toMatch(/^script-src 'self'; object-src 'none'; base-uri 'none'; connect-src 'self'( https:\/\/\S+)?$/)
    const e2e = (manifestConfig as unknown as ManifestFn)({ mode: 'e2e', command: 'build' })
    expect((e2e.content_security_policy as { extension_pages: string }).extension_pages).toBe(extensionPagesCsp('https://applywise-e2e.supabase.co'))
    const dev = (manifestConfig as unknown as ManifestFn)({ mode: 'development', command: 'serve' })
    expect(dev.content_security_policy).toBeUndefined()
  })
})
