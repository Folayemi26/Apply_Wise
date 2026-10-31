// Content script. Injected only when the user scans a page (activeTab or an
// optional site permission), never declared for all sites in the manifest.
import type { CaptureResponse, ContentRequest, NavigatedMessage } from '@/domain/messages'
import { capturePage, waitForJobContent } from '@/extraction/capture'

declare global {
  interface Window {
    __applywiseContentLoaded?: boolean
  }
}

if (!window.__applywiseContentLoaded) {
  window.__applywiseContentLoaded = true

  chrome.runtime.onMessage.addListener((message: ContentRequest, _sender, sendResponse) => {
    if (message?.type === 'applywise:ping') {
      sendResponse({ ok: true })
      return false
    }
    if (message?.type === 'applywise:capture') {
      void waitForJobContent(document, location.href)
        .then((ready) => capturePage(document, location.href, ready))
        .then(
          (snapshot): CaptureResponse => ({ ok: true, snapshot }),
          (error: unknown): CaptureResponse => ({ ok: false, error: String(error) }),
        )
        .then(sendResponse)
      return true // async response
    }
    return false
  })

  // Single-page job boards (Ashby, LinkedIn, Workday) change the URL without
  // reloading, so report it and let the side panel offer a rescan.
  let lastUrl = location.href
  setInterval(() => {
    if (location.href === lastUrl) return
    lastUrl = location.href
    const message: NavigatedMessage = { type: 'applywise:navigated', url: lastUrl }
    chrome.runtime.sendMessage(message).catch(() => {
      // No extension page is listening; nothing to do.
    })
  }, 1_000)
}
