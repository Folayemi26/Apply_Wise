import type { Evidence } from '@/domain/evidence'
import type { JobExtraction, SkillMention } from '@/domain/job'
import type { ResumeSection, ResumeSummary } from '@/domain/resume'
import { findSkillMatches } from '@/extraction/skills'

export type CoverageTier = 'required' | 'preferred'

export interface SkillCoverage {
  name: string
  kind: SkillMention['kind']
  found: boolean
  /** The posting's sentence that names the skill. */
  postingEvidence: Evidence
  /** Lines in the resume that mention it (at most two). Empty when missing. */
  resumeEvidence: Evidence[]
}

export interface TierCoverage {
  found: SkillCoverage[]
  missing: SkillCoverage[]
}

export interface CoverageResult {
  tiers: Record<CoverageTier, TierCoverage>
  /** Skills the posting only mentions; shown for context, never counted. */
  mentioned: SkillCoverage[]
  /** False when the posting names no skills from the dictionary, so there is nothing to compare. */
  hasPostingSkills: boolean
}

const MAX_QUOTES = 2

/** Where a resume section sits, for evidence quotes. */
export function sectionLocation(section: ResumeSection) {
  return section.heading ? `Section "${section.heading}"` : section.kind === 'contact' ? 'Top of resume' : 'Before the first heading'
}

/** The trimmed line of `text` that contains `index`. */
export function lineAt(text: string, index: number) {
  const start = text.lastIndexOf('\n', index - 1) + 1
  const end = text.indexOf('\n', index)
  return text.slice(start, end === -1 ? undefined : end).trim()
}

/** Every resume line naming each skill, keyed by skill name. Contact details are ranked last. */
export function resumeSkillEvidence(resume: Pick<ResumeSummary, 'sections'>): Map<string, Evidence[]> {
  const byName = new Map<string, Evidence[]>()
  const ordered = [...resume.sections].sort((a, b) => Number(a.kind === 'contact') - Number(b.kind === 'contact'))
  for (const section of ordered) {
    const location = sectionLocation(section)
    for (const { name, index } of findSkillMatches(section.text)) {
      const quotes = byName.get(name) ?? []
      const text = lineAt(section.text, index)
      if (!quotes.some((quote) => quote.text === text)) quotes.push({ text, source: 'resume', location })
      byName.set(name, quotes)
    }
  }
  return byName
}

/**
 * Compares one resume version with the skills a posting names, using the same skills dictionary on both
 * sides. Each result quotes the posting and, when found, the resume line. Only `required` and `preferred`
 * skills are counted. `matchScore` (./match) turns these counts into the match rating.
 */
export function assessCoverage(job: Pick<JobExtraction, 'skills'>, resume: Pick<ResumeSummary, 'sections'>): CoverageResult {
  const inResume = resumeSkillEvidence(resume)
  const result: CoverageResult = {
    tiers: { required: { found: [], missing: [] }, preferred: { found: [], missing: [] } },
    mentioned: [],
    hasPostingSkills: job.skills.length > 0,
  }
  for (const skill of job.skills) {
    const quotes = (inResume.get(skill.name) ?? []).slice(0, MAX_QUOTES)
    const item: SkillCoverage = {
      name: skill.name,
      kind: skill.kind,
      found: quotes.length > 0,
      postingEvidence: skill.evidence,
      resumeEvidence: quotes,
    }
    if (skill.kind === 'mentioned') result.mentioned.push(item)
    else result.tiers[skill.kind][item.found ? 'found' : 'missing'].push(item)
  }
  return result
}

export function tierTotal(tier: TierCoverage) {
  return tier.found.length + tier.missing.length
}
