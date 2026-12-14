import type { Profile } from '@/domain/profile'
import type { ResumeSummary } from '@/domain/resume'
import { findSkills } from '@/extraction/skills'

/**
 * Recognized skills in a resume that the profile doesn't list yet, in dictionary order. Contact details
 * are skipped, so a URL like github.com never turns into a skill.
 */
export function skillsToOffer(resume: Pick<ResumeSummary, 'sections'>, profile: Pick<Profile, 'skills'>): string[] {
  const text = resume.sections
    .filter((section) => section.kind !== 'contact')
    .map((section) => section.text)
    .join('\n')
  const have = new Set(profile.skills.map((skill) => skill.toLowerCase()))
  return findSkills(text).filter((skill) => !have.has(skill.toLowerCase()))
}

/** Adds skills to a profile's list: keeps every existing skill and its order, and ignores repeats. */
export function mergeSkills(existing: string[], additions: string[]): string[] {
  const seen = new Set(existing.map((skill) => skill.toLowerCase()))
  const merged = [...existing]
  for (const skill of additions) {
    const key = skill.trim().toLowerCase()
    if (key && !seen.has(key)) {
      seen.add(key)
      merged.push(skill.trim())
    }
  }
  return merged
}
