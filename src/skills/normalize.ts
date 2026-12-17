import { COLLECTIONS } from './collections'
import type { SkillCollection } from './types'

/** Case-, spacing-, and punctuation-insensitive form of a skill term ("Month-end  close" → "month end close"). */
export function normalizeTerm(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, ' ').trim()
}

const collapse = (text: string) => text.normalize('NFKC').replace(/\s+/g, ' ').trim()

interface Entry {
  name: string
  /** Set for case-sensitive terms: the exact spelling that must be typed. */
  exact: string | null
}

export function buildCanonicalIndex(collections: SkillCollection[] = COLLECTIONS) {
  const index = new Map<string, Entry[]>()
  for (const { skills } of collections) {
    for (const { name, aliases = [], phrases = [], caseSensitive, matchName = true } of skills) {
      const strict = [...(matchName ? [name] : []), ...aliases].map((term) => ({ term, exact: caseSensitive ? term : null }))
      for (const { term, exact } of [...strict, ...phrases.map((term) => ({ term, exact: null }))]) {
        const key = normalizeTerm(term)
        index.set(key, [...(index.get(key) ?? []), { name, exact }])
      }
    }
  }
  return index
}

const INDEX = buildCanonicalIndex()

/**
 * The standard name when the whole text is a known skill name, alias, or phrase ("js" → "JavaScript",
 * "discounted cash flow" → "DCF"); otherwise null. Case-sensitive terms must be typed as written.
 */
export function canonicalSkill(text: string): string | null {
  const entries = INDEX.get(normalizeTerm(text)) ?? []
  return entries.find((entry) => entry.exact === null || entry.exact === collapse(text))?.name ?? null
}
