import { describe, expect, it } from 'vitest'
import { isWebUrl } from './url'

describe('isWebUrl', () => {
  it.each([
    ['https://job-boards.greenhouse.io/acme/jobs/1', true],
    ['http://localhost:3000/jobs?id=2', true],
    ['HTTPS://EXAMPLE.COM/', true],
    ['javascript:alert(1)', false],
    ['file:///etc/passwd', false],
    ['chrome://settings', false],
    ['chrome-extension://abc/popup.html', false],
    ['data:text/html,<p>hi</p>', false],
    ['not a url', false],
    [undefined, false],
  ])('%s -> %s', (url, expected) => {
    expect(isWebUrl(url)).toBe(expected)
  })
})
