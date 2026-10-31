import { describe, expect, it } from 'vitest'
import { resolveTheme } from '@/hooks/use-theme'
import { isScannableUrl } from './tabs'

describe('isScannableUrl', () => {
  it.each([
    ['https://boards.greenhouse.io/acme/jobs/1', true],
    ['http://localhost:3000/jobs', true],
    ['chrome://extensions', false],
    ['chrome-extension://abc/popup.html', false],
    ['https://chromewebstore.google.com/detail/x', false],
    ['file:///tmp/job.html', false],
    [undefined, false],
  ])('%s -> %s', (url, expected) => {
    expect(isScannableUrl(url)).toBe(expected)
  })
})

describe('resolveTheme', () => {
  it('follows the system only in system mode', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})
