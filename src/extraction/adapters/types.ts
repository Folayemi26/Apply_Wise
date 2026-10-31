import type { CapturedKey, CapturedValue, Platform } from '@/domain/job'
import { inlineText } from '../dom/text'

export interface AdapterCapture {
  values: Partial<Record<CapturedKey, CapturedValue>>
  /** Element holding the job description, if found. */
  description: Element | null
  descriptionLocation: string
  /** Application form container, if one is visible. */
  formRoot: ParentNode | null
}

/**
 * Platform adapters locate job content using each site's markup. They run in
 * the page (content script). Shared rules turn the capture into fields.
 */
export interface Adapter {
  platform: Platform
  label: string
  matches(url: URL, doc: Document): boolean
  /** True once client-rendered job content is present. */
  isReady(doc: Document): boolean
  /** How long to wait for isReady. Platforms that render client-side need longer. */
  maxWaitMs?: number
  capture(doc: Document, url: URL): AdapterCapture
}

export function layoutValue(el: Element | null, location: string): CapturedValue | undefined {
  const value = inlineText(el)
  return value ? { value, source: 'page_metadata', location } : undefined
}

export function urlValue(value: string | undefined, location: string): CapturedValue | undefined {
  return value ? { value, source: 'page_metadata', location } : undefined
}

/** Turns a URL slug like `acme-labs` into `Acme Labs`. */
export function titleCaseSlug(slug: string | undefined): string | undefined {
  if (!slug) return undefined
  return decodeURIComponent(slug)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export function compact<T extends object>(values: T): T {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as T
}
