import { cleanText, firstMatch } from '../dom/text'
import { type Adapter, compact, layoutValue, urlValue } from './types'

const DESCRIPTION_CANDIDATES = [
  '[itemprop="description"]',
  '[data-testid*="job-description" i]',
  '[class*="job-description" i]',
  '[id*="job-description" i]',
  '[class*="jobDescription" i]',
  '[class*="job-details" i]',
  '[class*="posting" i] [class*="description" i]',
  '[class*="description" i]',
  'article',
  'main',
  '[role="main"]',
]
const MIN_DESCRIPTION_CHARS = 300

/** Picks the smallest candidate element that still holds most of the job text. */
function findDescription(doc: Document): Element | null {
  let best: Element | null = null
  let bestLength = 0
  for (const selector of DESCRIPTION_CANDIDATES) {
    for (const el of doc.querySelectorAll(selector)) {
      const length = cleanText(el.textContent).length
      if (length >= MIN_DESCRIPTION_CHARS && length > bestLength * 1.5) {
        best = el
        bestLength = length
      }
    }
    // Specific selectors win over broad ones once something substantial is found.
    if (best && selector === '[class*="description" i]') break
  }
  return best
}

function meta(doc: Document, selector: string): string | undefined {
  return doc.querySelector<HTMLMetaElement>(selector)?.content?.trim() || undefined
}

export const generic: Adapter = {
  platform: 'generic',
  label: 'Generic page',
  matches: () => true,
  // Most company career pages render on the server; don't keep users waiting.
  maxWaitMs: 1_500,
  isReady: (doc) => !!doc.querySelector('h1') && cleanText(doc.body?.textContent).length > MIN_DESCRIPTION_CHARS,
  capture(doc) {
    const h1 = firstMatch(doc, ['main h1', 'article h1', 'h1'])
    return {
      values: compact({
        title: layoutValue(h1, 'Page heading') ?? urlValue(meta(doc, 'meta[property="og:title"]'), 'Page metadata (og:title)'),
        company: urlValue(meta(doc, 'meta[property="og:site_name"]'), 'Page metadata (og:site_name)'),
      }),
      description: findDescription(doc),
      descriptionLocation: 'Page content',
      formRoot:
        Array.from(doc.querySelectorAll('form')).find(
          (form) => form.querySelector('input[type="file"]') || /apply/i.test(form.getAttribute('action') ?? ''),
        ) ?? null,
    }
  },
}
