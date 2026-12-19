import type { RequirementCategory, RequirementResult } from '@/domain/eligibility'
import { type CoverageResult, tierTotal } from './coverage'

/** A required skill counts this many times as much as a preferred one. */
export const REQUIRED_WEIGHT = 2

export type MatchBand = 'strong' | 'good' | 'partial' | 'low'

export const BAND_LABELS: Record<MatchBand, string> = {
  strong: 'Strong match',
  good: 'Good foundation',
  partial: 'Partial match',
  low: 'Needs work',
}

export interface TierCount {
  found: number
  total: number
}

export interface MatchScore {
  /** 0 to 100, rounded. */
  percent: number
  band: MatchBand
  required: TierCount
  preferred: TierCount
}

export function bandOf(percent: number): MatchBand {
  if (percent >= 80) return 'strong'
  if (percent >= 60) return 'good'
  if (percent >= 40) return 'partial'
  return 'low'
}

function percentOf(required: TierCount, preferred: TierCount): number {
  const possible = REQUIRED_WEIGHT * required.total + preferred.total
  return Math.round((100 * (REQUIRED_WEIGHT * required.found + preferred.found)) / possible)
}

/**
 * How much of the posting's recognized skills one resume version shows, with required skills weighted
 * twice. Plain arithmetic over the keyword coverage counts: not an ATS score and not a hiring prediction.
 * Null when the posting names no required or preferred skill, so there is nothing to score.
 */
export function matchScore(coverage: CoverageResult): MatchScore | null {
  const required = { found: coverage.tiers.required.found.length, total: tierTotal(coverage.tiers.required) }
  const preferred = { found: coverage.tiers.preferred.found.length, total: tierTotal(coverage.tiers.preferred) }
  if (required.total + preferred.total === 0) return null
  const percent = percentOf(required, preferred)
  return { percent, band: bandOf(percent), required, preferred }
}

/**
 * Percentage points the score would rise by if this version also showed every skill in `skills`. Skills
 * that are already detected, or that the posting doesn't count, add nothing.
 */
export function scoreGain(coverage: CoverageResult, skills: string | string[]): number {
  const score = matchScore(coverage)
  if (!score) return 0
  const names = new Set(typeof skills === 'string' ? [skills] : skills)
  const added = (tier: 'required' | 'preferred') =>
    new Set(coverage.tiers[tier].missing.filter((item) => names.has(item.name)).map((item) => item.name)).size
  const required = { ...score.required, found: score.required.found + added('required') }
  const preferred = { ...score.preferred, found: score.preferred.found + added('preferred') }
  return percentOf(required, preferred) - score.percent
}

/** The profile categories the "Profile fit" tile counts: the posting's academic and experience requirements. */
const FIT_CATEGORIES: RequirementCategory[] = ['education', 'field_of_study', 'graduation', 'gpa', 'experience']

/**
 * How many of the posting's degree, field, graduation, GPA, and experience requirements the profile meets,
 * from the Eligibility comparison. Null when the posting states none of them.
 */
export function profileFit(results: RequirementResult[]): TierCount | null {
  const rows = results.filter((result) => FIT_CATEGORIES.includes(result.category))
  if (!rows.length) return null
  return { found: rows.filter((result) => result.status === 'met').length, total: rows.length }
}
