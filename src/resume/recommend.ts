import type { Evidence } from '@/domain/evidence'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'
import { assessCoverage, type CoverageResult, type CoverageTier, tierTotal } from './coverage'
import { unrecognizedRequirements } from './requirements'

export interface TierCount {
  found: number
  total: number
}

/** A posting skill detected in a version, with the quotes that show why. */
export interface DetectedSkill {
  name: string
  tier: CoverageTier
  postingEvidence: Evidence
  /** The first resume line naming the skill. */
  resumeEvidence: Evidence | null
}

/**
 * `no_text`: ApplyWise read no text from this version, so it can't be ranked.
 * `no_sections`: no section headings were detected; skills were still matched across the whole text.
 */
export type ReadIssue = 'no_text' | 'no_sections'

export interface VersionRow {
  id: string
  name: string
  uploadedAt: number
  required: TierCount
  preferred: TierCount
  detected: DetectedSkill[]
  readIssue: ReadIssue | null
  /** False for versions with no text; they are listed after the ranked ones. */
  ranked: boolean
}

export type RecommendationStatus = 'recommended' | 'single' | 'no_skills' | 'no_text'

/** How a tie was settled: the newest upload, or (equal upload times) a fixed order by id. */
export type TieBreak = 'newest' | 'fixed_order'

export interface Recommendation {
  status: RecommendationStatus
  /** The default version to use; null when there is nothing to compare. */
  recommendedId: string | null
  /** Ranked versions best first, then versions that couldn't be ranked. */
  rows: VersionRow[]
  /** Plain sentences explaining the pick, built only from the counts and skill names. */
  reasons: string[]
  /** Set when other versions had exactly the same coverage. A tie never means one resume is better. */
  tieBreak: TieBreak | null
  /** Names of the versions tied with the pick. */
  tiedWith: string[]
  /** Skills detected only in the pick, with posting and resume excerpts. */
  distinguishing: DetectedSkill[]
  /** Posting requirements that name no recognized skill: listed for review under Not counted, not counted. */
  unrecognizedCount: number
}

const TIERS: CoverageTier[] = ['required', 'preferred']

function readIssueOf(resume: Pick<ResumeSummary, 'text' | 'sections'>): ReadIssue | null {
  if (!resume.text.trim()) return 'no_text'
  if (resume.sections.every((section) => section.heading === null)) return 'no_sections'
  return null
}

function rowFor(resume: ResumeSummary, coverage: CoverageResult): VersionRow {
  const count = (tier: CoverageTier): TierCount => ({ found: coverage.tiers[tier].found.length, total: tierTotal(coverage.tiers[tier]) })
  const readIssue = readIssueOf(resume)
  return {
    id: resume.id,
    name: resume.name,
    uploadedAt: resume.uploadedAt,
    required: count('required'),
    preferred: count('preferred'),
    detected: TIERS.flatMap((tier) =>
      coverage.tiers[tier].found.map((skill) => ({
        name: skill.name,
        tier,
        postingEvidence: skill.postingEvidence,
        resumeEvidence: skill.resumeEvidence[0] ?? null,
      })),
    ),
    readIssue,
    ranked: readIssue !== 'no_text',
  }
}

/** Default first: more required skills, then more preferred skills, then the newest upload, then id. */
function compare(a: VersionRow, b: VersionRow) {
  return (
    b.required.found - a.required.found ||
    b.preferred.found - a.preferred.found ||
    b.uploadedAt - a.uploadedAt ||
    a.id.localeCompare(b.id)
  )
}

const sameCounts = (a: VersionRow, b: VersionRow) => a.required.found === b.required.found && a.preferred.found === b.preferred.found

const quoted = (names: string[]) => names.map((name) => `“${name}”`).join(names.length === 2 ? ' and ' : ', ')

function listOf(names: string[]) {
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`
}

function counted(row: VersionRow, tier: CoverageTier) {
  const { found, total } = row[tier]
  return `${found} of ${total} ${tier} ${total === 1 ? 'skill' : 'skills'}`
}

/**
 * Picks a default resume version from skill coverage alone: required skills first, then preferred. Every
 * version is scored against the same posting skills with the same dictionary. Ties go to the newest
 * upload (then a fixed order), and the reasons say so without implying the pick is better. Detection is
 * keyword-based, so nothing here says the applicant lacks a skill.
 */
export function recommendResume(
  job: Pick<JobExtraction, 'skills'> & Partial<Pick<JobExtraction, 'qualifications'>>,
  resumes: ResumeSummary[],
): Recommendation {
  const unrecognizedCount = job.qualifications ? unrecognizedRequirements({ qualifications: job.qualifications }).length : 0
  const reviewNote =
    unrecognizedCount === 0
      ? []
      : [
          unrecognizedCount === 1
            ? "1 requirement wasn't recognized as a skill and isn't counted; review it under Not counted in the skills card."
            : `${unrecognizedCount} requirements weren't recognized as skills and aren't counted; review them under Not counted in the skills card.`,
        ]
  const all = resumes.map((resume) => rowFor(resume, assessCoverage(job, resume)))
  const ranked = all.filter((row) => row.ranked).sort(compare)
  const rows = [...ranked, ...all.filter((row) => !row.ranked)]
  const none = { recommendedId: null, rows, reasons: [], tieBreak: null, tiedWith: [], distinguishing: [], unrecognizedCount }

  const first = rows[0]
  if (!first || first.required.total + first.preferred.total === 0) return { status: 'no_skills', ...none }

  const [best, ...others] = ranked
  if (!best) return { status: 'no_text', ...none }

  const tiers = TIERS.filter((tier) => best[tier].total > 0)
  const both = tiers.map((tier) => counted(best, tier)).join(' and ')
  const reasons: string[] = []

  if (others.length === 0) {
    const only = rows.length > 1 ? 'This is the only version ApplyWise could read.' : 'This is your only version.'
    reasons.push(`${only} ApplyWise detected ${both} in it.`)
    return { status: 'single', ...none, recommendedId: best.id, reasons: [...reasons, ...reviewNote] }
  }

  const tied = others.filter((row) => sameCounts(row, best))
  const runnerUp = others.find((row) => !sameCounts(row, best))
  let tieBreak: TieBreak | null = null

  if (tied.length > 0) {
    tieBreak = tied.every((row) => row.uploadedAt < best.uploadedAt) ? 'newest' : 'fixed_order'
    reasons.push(`${both} detected.`)
    reasons.push(
      tieBreak === 'newest'
        ? `Tied with ${quoted(tied.map((row) => row.name))} on required and preferred skill coverage. The newest upload is shown as the default; this doesn't mean it's a better resume.`
        : `Tied with ${quoted(tied.map((row) => row.name))} on required and preferred skill coverage, and uploaded at the same time. One is shown as the default by a fixed order; this doesn't mean it's a better resume.`,
    )
  } else if (runnerUp) {
    if (best.required.found > runnerUp.required.found) {
      reasons.push(`${counted(best, 'required')} detected, more than any other version (next best: ${runnerUp.required.found} of ${runnerUp.required.total}).`)
      if (best.preferred.total > 0) reasons.push(`${counted(best, 'preferred')} detected.`)
    } else {
      reasons.push(`${counted(best, 'required')} detected, the same as the next best version.`)
      reasons.push(
        `${counted(best, 'preferred')} detected, more than any other version (next best: ${runnerUp.preferred.found} of ${runnerUp.preferred.total}).`,
      )
    }
  }

  // On a tie, each version can show skills the other doesn't, so naming only the pick's would make it look
  // better. Those are left to the coverage card, where both versions can be compared.
  const elsewhere = new Set(others.flatMap((row) => row.detected.map((skill) => skill.name)))
  const distinguishing = tieBreak ? [] : best.detected.filter((skill) => !elsewhere.has(skill.name))
  if (distinguishing.length > 0) {
    const names = distinguishing.map((skill) => skill.name)
    reasons.push(`${listOf(names)} ${names.length === 1 ? 'was' : 'were'} detected only in this version.`)
  }

  return {
    status: 'recommended',
    recommendedId: best.id,
    rows,
    reasons: [...reasons, ...reviewNote],
    tieBreak,
    tiedWith: tied.map((row) => row.name),
    distinguishing,
    unrecognizedCount,
  }
}
