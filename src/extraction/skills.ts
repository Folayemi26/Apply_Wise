/**
 * Skill recognition lives in `src/skills`: modular collections for technology, transferable skills, and
 * other industries, one shared matcher, and name normalization. Re-exported here for existing importers.
 */
export { canonicalSkill, findSkillMatches, findSkills, SKILL_NAMES, type SkillMatch } from '@/skills'
