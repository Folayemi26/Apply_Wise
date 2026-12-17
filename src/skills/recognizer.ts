import { COLLECTIONS } from './collections'
import type { SkillCollection, SkillDomain } from './types'

/** Where a match came from. Only `dictionary` exists today; an AI recognizer would add its own source. */
export type SkillMatchSource = 'dictionary'

export interface SkillMatch {
  /** Standard skill name. */
  name: string
  /** Where the mention starts in the text. */
  index: number
  /** The text that matched (e.g. "JS" for JavaScript). */
  match: string
  source: SkillMatchSource
}

/**
 * Finds skill mentions in text. Basic matching uses the dictionary recognizer alone; a contextual
 * recognizer (for example, AI-assisted) can be added beside it later, without anything depending on it.
 */
export interface SkillRecognizer {
  id: string
  recognize(text: string): SkillMatch[]
}

interface CompiledSkill {
  name: string
  domain: SkillDomain
  patterns: RegExp[]
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function pattern(terms: string[], name: string, flags: string) {
  // Custom boundaries: names like "C++", "C#", and ".NET" end in non-word characters.
  // Single letters must not match "C-suite", "C++", or "R&D".
  const tail = name.length === 1 ? "(?![\\w+#&'-])" : '(?![\\w+#])'
  return new RegExp(`(?<![\\w.+#-])(?:${terms.map(escape).join('|')})${tail}`, flags)
}

export function compileCollections(collections: SkillCollection[]): CompiledSkill[] {
  return collections.flatMap(({ domain, skills }) =>
    skills.map(({ name, aliases = [], phrases = [], caseSensitive, matchName = true }) => {
      const strict = [...(matchName ? [name] : []), ...aliases]
      const patterns = [pattern(strict, name, caseSensitive ? '' : 'i')]
      if (phrases.length) patterns.push(pattern(phrases, name, 'i'))
      return { name, domain, patterns }
    }),
  )
}

/** Matches the standard names, aliases, and phrases of the given collections, on word boundaries. */
export function createDictionaryRecognizer(collections: SkillCollection[] = COLLECTIONS): SkillRecognizer & { skills: CompiledSkill[] } {
  const skills = compileCollections(collections)
  return {
    id: 'dictionary',
    skills,
    recognize(text) {
      const matches: SkillMatch[] = []
      for (const { name, patterns } of skills) {
        for (const regex of patterns) {
          for (const found of text.matchAll(new RegExp(regex.source, `${regex.flags}g`))) {
            matches.push({ name, index: found.index, match: found[0], source: 'dictionary' })
          }
        }
      }
      return matches
    },
  }
}

export const dictionaryRecognizer = createDictionaryRecognizer()

/** Every mention found by the given recognizers, in reading order, without duplicates. */
export function recognizeSkills(text: string, recognizers: SkillRecognizer[] = [dictionaryRecognizer]): SkillMatch[] {
  const seen = new Set<string>()
  const matches: SkillMatch[] = []
  for (const recognizer of recognizers) {
    for (const match of recognizer.recognize(text)) {
      const key = `${match.name}|${match.index}`
      if (seen.has(key)) continue
      seen.add(key)
      matches.push(match)
    }
  }
  return matches.sort((a, b) => a.index - b.index || a.name.localeCompare(b.name))
}
