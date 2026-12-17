export { COLLECTIONS } from './collections'
export { findSkillMatches, findSkills, SKILL_NAMES } from './match'
export { canonicalSkill, normalizeTerm } from './normalize'
export { isRecognizedSkill, MAX_SKILL_LENGTH, parseProfileSkills } from './profile'
export {
  createDictionaryRecognizer,
  dictionaryRecognizer,
  recognizeSkills,
  type SkillMatch,
  type SkillMatchSource,
  type SkillRecognizer,
} from './recognizer'
export type { SkillCollection, SkillDefinition, SkillDomain } from './types'
