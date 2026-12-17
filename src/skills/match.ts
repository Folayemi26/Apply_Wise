import { COLLECTIONS } from './collections'
import { recognizeSkills, type SkillMatch } from './recognizer'

/** Every standard skill name, in collection order. */
export const SKILL_NAMES = COLLECTIONS.flatMap((collection) => collection.skills.map((skill) => skill.name))
const ORDER = new Map(SKILL_NAMES.map((name, i) => [name, i]))

/** Skill names mentioned in `text`, in dictionary order. */
export function findSkills(text: string): string[] {
  const names = [...new Set(recognizeSkills(text).map((match) => match.name))]
  return names.sort((a, b) => (ORDER.get(a) ?? Infinity) - (ORDER.get(b) ?? Infinity))
}

/** Every skill mention in `text`, in reading order, with the same rules as `findSkills`. */
export function findSkillMatches(text: string): SkillMatch[] {
  return recognizeSkills(text)
}
