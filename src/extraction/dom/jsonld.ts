import type { CapturedKey, CapturedValue } from '@/domain/job'
import { cleanText } from './text'

type Json = Record<string, unknown>

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value])
const str = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? cleanText(value) : typeof value === 'number' ? String(value) : null

function isJobPosting(node: unknown): node is Json {
  return (
    typeof node === 'object' && node !== null && asArray((node as Json)['@type']).some((type) => type === 'JobPosting')
  )
}

/** Finds the first schema.org JobPosting in the page's JSON-LD, including inside @graph. */
export function findJobPosting(doc: Document): Json | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown
    try {
      data = JSON.parse(script.textContent ?? '')
    } catch {
      continue
    }
    const queue = asArray(data)
    while (queue.length) {
      const node = queue.shift()
      if (isJobPosting(node)) return node
      if (node && typeof node === 'object') queue.push(...asArray((node as Json)['@graph']))
    }
  }
  return null
}

function formatLocation(posting: Json): string | null {
  const parts = asArray(posting.jobLocation)
    .map((loc) => {
      const address = (loc as Json | null)?.address as Json | string | undefined
      if (typeof address === 'string') return address
      if (!address) return str((loc as Json | null)?.name)
      return [address.addressLocality, address.addressRegion, address.addressCountry]
        .map((part) => (part && typeof part === 'object' ? (part as Json).name : part))
        .map(str)
        .filter(Boolean)
        .join(', ')
    })
    .filter((loc): loc is string => !!loc)
  return parts.length ? [...new Set(parts)].join(' · ') : null
}

function formatSalary(posting: Json): string | null {
  const salary = posting.baseSalary as Json | undefined
  if (!salary || typeof salary !== 'object') return null
  const currency = str(salary.currency) ?? ''
  const value = salary.value as Json | number | string | undefined
  const unit = value && typeof value === 'object' ? str(value.unitText) : null
  const amount =
    value && typeof value === 'object'
      ? [str(value.minValue), str(value.maxValue)].filter(Boolean).join(' - ') || str(value.value)
      : str(value)
  if (!amount) return null
  return [currency, amount, unit ? `per ${unit.toLowerCase()}` : null].filter(Boolean).join(' ')
}

export interface JsonLdCapture {
  values: Partial<Record<CapturedKey, CapturedValue>>
  descriptionHtml: string | null
}

export function readJobPostingJsonLd(doc: Document): JsonLdCapture | null {
  const posting = findJobPosting(doc)
  if (!posting) return null

  const values: Partial<Record<CapturedKey, CapturedValue>> = {}
  const set = (key: CapturedKey, value: string | null, property: string) => {
    if (value) values[key] = { value, source: 'structured_data', location: `JobPosting.${property}` }
  }
  const org = posting.hiringOrganization
  const identifier = posting.identifier

  set('title', str(posting.title), 'title')
  set('company', typeof org === 'string' ? str(org) : str((org as Json | undefined)?.name), 'hiringOrganization')
  set('location', formatLocation(posting), 'jobLocation')
  set(
    'jobId',
    identifier && typeof identifier === 'object' ? str((identifier as Json).value) : str(identifier),
    'identifier',
  )
  set('employmentType', asArray(posting.employmentType).map(str).filter(Boolean).join(', ') || null, 'employmentType')
  set('workplaceType', asArray(posting.jobLocationType).map(str).filter(Boolean).join(', ') || null, 'jobLocationType')
  set('salary', formatSalary(posting), 'baseSalary')
  set('datePosted', str(posting.datePosted), 'datePosted')
  set('validThrough', str(posting.validThrough), 'validThrough')

  return { values, descriptionHtml: str(posting.description) ? String(posting.description) : null }
}
