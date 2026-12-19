import { isWebUrl } from '@/domain/url'

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  // Browser tests open extension pages as tabs, so they name the target tab explicitly.
  if (import.meta.env.MODE === 'e2e') {
    const tabId = Number(new URLSearchParams(location.search).get('tabId'))
    if (tabId) return chrome.tabs.get(tabId)
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

/** Opens a web address in a new tab. Anything that isn't http or https is ignored. */
export function openWebUrl(url: string): void {
  if (isWebUrl(url)) void chrome.tabs.create({ url })
}

/** The privacy policy page bundled with the extension. */
export const PRIVACY_PAGE = 'src/app/privacy/index.html'

/** Opens the bundled privacy policy in a new tab. */
export function openPrivacyPolicy(): void {
  void chrome.tabs.create({ url: chrome.runtime.getURL(PRIVACY_PAGE) })
}

/** Chrome blocks scripts on its own pages and the Web Store, so those can't be scanned. */
export function isScannableUrl(url: string | undefined): url is string {
  if (!url || !/^https?:\/\//.test(url)) return false
  const { hostname, pathname } = new URL(url)
  if (hostname === 'chromewebstore.google.com') return false
  if (hostname === 'chrome.google.com' && pathname.startsWith('/webstore')) return false
  return true
}
