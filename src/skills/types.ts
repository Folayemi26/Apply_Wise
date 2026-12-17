/** Industries ApplyWise has skill collections for. `general` holds transferable professional skills. */
export type SkillDomain = 'general' | 'technology' | 'finance' | 'accounting' | 'marketing' | 'consulting' | 'healthcare' | 'supply_chain'

/**
 * One skill: its standard display name and the other ways postings and resumes write it. Patterns match
 * on word boundaries, case-insensitively unless `caseSensitive` is set (for short names like "C" or "CPA").
 */
export interface SkillDefinition {
  name: string
  aliases?: string[]
  caseSensitive?: boolean
  /** Spelled-out forms matched in any case, even when `caseSensitive` is set for the short name. */
  phrases?: string[]
  /** False when the display name alone is too ambiguous to match (e.g. "Go"). */
  matchName?: boolean
}

/** A set of skills for one domain. Adding an industry means adding one collection. */
export interface SkillCollection {
  domain: SkillDomain
  skills: SkillDefinition[]
}
