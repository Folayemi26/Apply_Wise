import { findSkills, SKILL_NAMES } from './match'
import { canonicalSkill } from './normalize'

export const MAX_SKILL_LENGTH = 60
const KNOWN = new Set(SKILL_NAMES)

/** True when the name is a standard skill name that postings and resumes are compared on. */
export const isRecognizedSkill = (name: string) => KNOWN.has(name)

/**
 * Reads a comma-, semicolon-, or line-separated skills list in the order typed. A whole entry that is a
 * known skill becomes its standard name ("js" → JavaScript); an entry that contains known skills keeps
 * those; anything else is kept as typed, so skills outside ApplyWise's collections are never dropped.
 * Repeats are removed regardless of case.
 */
export function parseProfileSkills(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (skill: string) => {
    const key = skill.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    out.push(skill)
  }
  for (const raw of text.split(/[,;\n]/)) {
    const entry = raw.replace(/\s+/g, ' ').trim()
    if (!entry) continue
    const canonical = canonicalSkill(entry)
    if (canonical) add(canonical)
    else {
      const contained = findSkills(entry)
      if (contained.length) contained.forEach(add)
      else add(entry.slice(0, MAX_SKILL_LENGTH))
    }
  }
  return out
}
