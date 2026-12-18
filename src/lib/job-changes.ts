import type { JobExtraction } from '@/domain/job'
import { ARRANGEMENT_LABELS, formatDate, formatSalary } from './format'
import { hashString } from './hash'
import { authorizationPill, checklistItems } from './summaries'

/** One difference between the saved copy of a posting and the page as it is now, in plain terms. */
export interface JobChange {
  id: string
  title: string
  /** The values side by side, e.g. "Jan 31, 2027 → Feb 14, 2027". */
  detail?: string
  /** Quotes from the saved copy (removed or replaced). */
  before: string[]
  /** Quotes from the page now (added or replacing). */
  after: string[]
}

/** How many quotes each side shows; the rest are counted. */
export const MAX_QUOTES = 3

const clean = (text: string) => text.replace(/\s+/g, ' ').trim()

type FieldKey = 'title' | 'company' | 'location' | 'employmentType' | 'workArrangement' | 'startDate' | 'duration' | 'deadline' | 'salary'

const FIELDS: { key: FieldKey; label: string; show: (job: JobExtraction) => string | null }[] = [
  { key: 'title', label: 'Job title', show: (job) => job.title.value },
  { key: 'company', label: 'Company', show: (job) => job.company.value },
  { key: 'location', label: 'Location', show: (job) => job.location.value },
  { key: 'workArrangement', label: 'Work arrangement', show: (job) => (job.workArrangement.value ? ARRANGEMENT_LABELS[job.workArrangement.value] : null) },
  { key: 'employmentType', label: 'Employment type', show: (job) => job.employmentType.value },
  { key: 'deadline', label: 'Deadline', show: (job) => (job.deadline.value ? formatDate(job.deadline.value) : null) },
  { key: 'startDate', label: 'Start date', show: (job) => job.startDate.value },
  { key: 'duration', label: 'Duration', show: (job) => job.duration.value },
  { key: 'salary', label: 'Pay', show: (job) => (job.salary.value ? formatSalary(job.salary.value) : null) },
]

const quotesOf = (job: JobExtraction, key: FieldKey) => job[key].evidence.map((evidence) => evidence.text)

/** A field whose value changed, with the page's wording for it from each version when that differs. */
function fieldChange(label: string, before: string | null, after: string | null, quotes: [string[], string[]]): JobChange | null {
  if ((before ? clean(before) : null) === (after ? clean(after) : null)) return null
  const title = !before ? `${label} added` : !after ? `${label} removed` : `${label} changed`
  return {
    id: `field-${label}`,
    title,
    detail: `${before ?? 'Not stated'} → ${after ?? 'Not stated'}`,
    before: missingFrom(quotes[0], quotes[1]),
    after: missingFrom(quotes[1], quotes[0]),
  }
}

/** Texts in `a` that aren't in `b`, ignoring spacing, in `a`'s order and without repeats. */
function missingFrom(a: string[], b: string[]): string[] {
  const other = new Set(b.map(clean))
  const seen = new Set<string>()
  return a.filter((text) => {
    const key = clean(text)
    if (!key || other.has(key) || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function count(noun: string, n: number) {
  return `${n} ${noun}${n === 1 ? '' : 's'}`
}

function listChange(id: string, subject: string, noun: string, before: string[], after: string[]): JobChange | null {
  const removed = missingFrom(before, after)
  const added = missingFrom(after, before)
  if (!removed.length && !added.length) return null
  const parts = [added.length && `${count(noun, added.length)} added`, removed.length && `${count(noun, removed.length)} removed`].filter(Boolean)
  return { id, title: `${subject}: ${parts.join(', ')}`, before: removed, after: added }
}

/**
 * What changed between the saved copy and the page now, most important first. Empty when nothing
 * the user would notice changed. Field values are compared, plus requirement, sponsorship, checklist,
 * and description text; quotes are verbatim from each version.
 */
export function describeChanges(saved: JobExtraction, now: JobExtraction): JobChange[] {
  const changes: JobChange[] = []
  // Sentences already quoted for a changed field, so the description diff doesn't repeat them.
  const quoted: string[] = []
  for (const field of FIELDS) {
    const change = fieldChange(field.label, field.show(saved), field.show(now), [quotesOf(saved, field.key), quotesOf(now, field.key)])
    if (!change) continue
    changes.push(change)
    quoted.push(...quotesOf(saved, field.key), ...quotesOf(now, field.key))
  }

  const statements = (job: JobExtraction) => job.authorizationStatements.map((s) => s.text)
  const before = authorizationPill(saved)
  const after = authorizationPill(now)
  const wording = listChange('sponsorship', 'Sponsorship wording', 'statement', statements(saved), statements(now))
  if (before.label !== after.label) {
    changes.push({
      id: 'sponsorship',
      title: 'Sponsorship changed',
      detail: `${before.label} → ${after.label}`,
      before: wording?.before ?? [],
      after: wording?.after ?? [],
    })
  } else if (wording) {
    changes.push({ ...wording, title: 'Sponsorship wording changed' })
  }

  const requirements = (job: JobExtraction) => job.qualifications.map((q) => q.evidence.text)
  const requirementChange = listChange('requirements', 'Requirements', 'requirement', requirements(saved), requirements(now))
  if (requirementChange) changes.push(requirementChange)

  const checklist = (job: JobExtraction) => checklistItems(job).map((item) => item.title)
  const checklistChange = listChange('checklist', 'Application checklist', 'item', checklist(saved), checklist(now))
  if (checklistChange) changes.push(checklistChange)

  // Description text that isn't already reported as a field, requirement, or sponsorship statement.
  const covered = new Set([...requirements(saved), ...requirements(now), ...statements(saved), ...statements(now), ...quoted].map(clean))
  const paragraphs = (job: JobExtraction) => job.blocks.map((b) => b.text).filter((text) => ![...covered].some((c) => c && clean(text).includes(c)))
  const description = listChange('description', 'Description', 'paragraph', paragraphs(saved), paragraphs(now))
  if (description) {
    const { before: removed, after: added } = description
    const title =
      removed.length && added.length ? 'Description text changed' : added.length ? `Description: ${count('paragraph', added.length)} added` : `Description: ${count('paragraph', removed.length)} removed`
    changes.push({ ...description, title })
  }
  return changes
}

/**
 * A fingerprint of what `describeChanges` compares, so "Keep the old one" can be remembered for
 * this version of the page and asked again only if the page changes once more.
 */
export function pageVersion(job: JobExtraction): string {
  const fields = FIELDS.map((field) => field.show(job) ?? '')
  const lists = [
    job.authorizationStatements.map((s) => s.text),
    job.qualifications.map((q) => q.evidence.text),
    checklistItems(job).map((item) => item.title),
    job.blocks.map((b) => b.text),
  ]
  return hashString(JSON.stringify([fields, lists].flat(2).map((text) => clean(String(text)))))
}
