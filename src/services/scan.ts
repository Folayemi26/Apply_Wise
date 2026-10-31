import contentScript from '@/app/content/index.ts?iife'
import type { JobExtraction } from '@/domain/job'
import { PageSnapshotSchema } from '@/domain/job'
import type { CaptureResponse, ContentRequest } from '@/domain/messages'
import { buildJobExtraction, looksLikeJobPosting } from '@/extraction/analyze'
import { appStore, type ScanFailure } from '@/state/app-store'
import { isScannableUrl } from './tabs'

export type ScanResult =
  | { ok: true; extraction: JobExtraction }
  | { ok: false; reason: ScanFailure; message: string }

const ACCESS_ERROR = /cannot access|permission|not allowed|cannot be scripted|extensions gallery/i

/**
 * Injects the content script into `tab` (needs an activeTab grant or an
 * optional site permission) and turns the captured page into a job extraction.
 */
export async function captureTab(tab: chrome.tabs.Tab): Promise<ScanResult> {
  if (tab.id === undefined || !isScannableUrl(tab.url)) {
    return {
      ok: false,
      reason: 'unsupported_page',
      message: "ApplyWise can't read this kind of page. Open a job posting on a regular website.",
    }
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: [contentScript] })
    const request: ContentRequest = { type: 'applywise:capture' }
    const response = (await chrome.tabs.sendMessage(tab.id, request)) as CaptureResponse | undefined
    if (!response?.ok) throw new Error(response?.error ?? 'The page did not respond')

    const snapshot = PageSnapshotSchema.parse(response.snapshot)
    if (!looksLikeJobPosting(snapshot)) {
      return {
        ok: false,
        reason: 'not_a_job',
        message: "This page doesn't look like a job posting. Open the posting itself and scan again.",
      }
    }
    return { ok: true, extraction: buildJobExtraction(snapshot) }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (ACCESS_ERROR.test(message)) {
      return {
        ok: false,
        reason: 'no_access',
        message: 'ApplyWise needs your permission to read this page. Click the ApplyWise icon in the toolbar while on the page.',
      }
    }
    return { ok: false, reason: 'error', message: `Scanning failed: ${message}` }
  }
}

/** Scans `tab` and records progress and the result in the shared store. */
export async function scanTab(tab: chrome.tabs.Tab): Promise<ScanResult> {
  const { startScan, finishScan } = appStore.getState()
  if (tab.id !== undefined) startScan({ id: tab.id, url: tab.url ?? '', title: tab.title ?? '' })
  const result = await captureTab(tab)
  if (tab.id !== undefined) {
    finishScan(tab.id, result.ok ? { extraction: result.extraction } : { failure: { reason: result.reason, message: result.message } })
  }
  return result
}
