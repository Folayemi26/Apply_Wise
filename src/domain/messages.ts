import type { PageSnapshot } from './job'

/** Messages between extension pages and the on-demand content script. */
export type ContentRequest = { type: 'applywise:ping' } | { type: 'applywise:capture' }

export type CaptureResponse = { ok: true; snapshot: PageSnapshot } | { ok: false; error: string }

/** Sent by the content script when a single-page app changes its URL. */
export interface NavigatedMessage {
  type: 'applywise:navigated'
  url: string
}

export function isNavigatedMessage(message: unknown): message is NavigatedMessage {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as { type?: unknown }).type === 'applywise:navigated' &&
    typeof (message as { url?: unknown }).url === 'string'
  )
}
