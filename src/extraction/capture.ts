import type { CapturedKey, CapturedValue, PageSnapshot, TextBlock } from '@/domain/job'
import { ashby } from './adapters/ashby'
import { generic } from './adapters/generic'
import { greenhouse } from './adapters/greenhouse'
import { lever } from './adapters/lever'
import { linkedin } from './adapters/linkedin'
import type { Adapter } from './adapters/types'
import { workday } from './adapters/workday'
import { collectBlocks } from './dom/blocks'
import { scanForm } from './dom/form'
import { readJobPostingJsonLd } from './dom/jsonld'
import { htmlToFragment } from './dom/text'

export const ADAPTERS: Adapter[] = [greenhouse, lever, ashby, workday, linkedin, generic]

export function selectAdapter(url: URL, doc: Document): Adapter {
  return ADAPTERS.find((adapter) => adapter.matches(url, doc)) ?? generic
}

/** The page's canonical link, if it is a web address; otherwise the page's own address. */
function canonicalUrl(doc: Document, url: URL): string {
  const href = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.getAttribute('href')
  try {
    const canonical = new URL(href || url.href, url.href)
    if (canonical.protocol !== 'http:' && canonical.protocol !== 'https:') return url.href
    canonical.hash = ''
    return canonical.toString()
  } catch {
    return url.href
  }
}

/**
 * Captures the job content of the current page as plain data. Page layout
 * values from the platform adapter take priority; JSON-LD fills gaps and
 * supplies the description when the layout one is missing.
 */
export function capturePage(doc: Document, href: string, ready: boolean): PageSnapshot {
  const url = new URL(href)
  const adapter = selectAdapter(url, doc)
  const capture = adapter.capture(doc, url)
  const jsonLd = readJobPostingJsonLd(doc)

  // Priority: page layout > structured data > values guessed from the URL.
  const values: Partial<Record<CapturedKey, CapturedValue>> = { ...jsonLd?.values }
  for (const [key, value] of Object.entries(capture.values) as [CapturedKey, CapturedValue][]) {
    if (value.location.endsWith('URL') && values[key]) continue
    values[key] = value
  }

  let blocks: TextBlock[] = capture.description ? collectBlocks(capture.description) : []
  let descriptionLocation = capture.descriptionLocation
  const jsonLdBlocks = jsonLd?.descriptionHtml
    ? collectBlocks(htmlToFragment(jsonLd.descriptionHtml), { checkVisibility: false })
    : []
  const blockChars = (list: TextBlock[]) => list.reduce((sum, block) => sum + block.text.length, 0)
  if (jsonLdBlocks.length && blockChars(jsonLdBlocks) > blockChars(blocks) * 1.2) {
    blocks = jsonLdBlocks
    descriptionLocation = 'Structured job data (JobPosting.description)'
  }

  return {
    url: url.href,
    canonicalUrl: canonicalUrl(doc, url),
    pageTitle: doc.title,
    platform: adapter.platform,
    capturedAt: new Date().toISOString(),
    ready,
    values,
    blocks,
    descriptionLocation,
    form: capture.formRoot ? scanForm(capture.formRoot, doc) : null,
  }
}

/** Resolves when the platform's job content has rendered, or after `timeoutMs`. */
export function waitForJobContent(doc: Document, href: string, timeoutMs = 6_000): Promise<boolean> {
  const adapter = selectAdapter(new URL(href), doc)
  if (adapter.isReady(doc)) return Promise.resolve(true)
  const limit = Math.min(timeoutMs, adapter.maxWaitMs ?? timeoutMs)
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (adapter.isReady(doc)) done(true)
    })
    const timer = setTimeout(() => done(false), limit)
    function done(ready: boolean) {
      observer.disconnect()
      clearTimeout(timer)
      resolve(ready)
    }
    observer.observe(doc.documentElement, { childList: true, subtree: true, characterData: true })
  })
}
