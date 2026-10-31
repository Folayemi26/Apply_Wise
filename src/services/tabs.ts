export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  // Browser tests open extension pages as tabs, so they name the target tab explicitly.
  if (import.meta.env.MODE === 'e2e') {
    const tabId = Number(new URLSearchParams(location.search).get('tabId'))
    if (tabId) return chrome.tabs.get(tabId)
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  return tab
}

/** Chrome blocks scripts on its own pages and the Web Store, so those can't be scanned. */
export function isScannableUrl(url: string | undefined): url is string {
  if (!url || !/^https?:\/\//.test(url)) return false
  const { hostname, pathname } = new URL(url)
  if (hostname === 'chromewebstore.google.com') return false
  if (hostname === 'chrome.google.com' && pathname.startsWith('/webstore')) return false
  return true
}
