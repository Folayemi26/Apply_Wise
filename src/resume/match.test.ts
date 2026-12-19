import { describe, expect, it } from 'vitest'
import type { RequirementResult } from '@/domain/eligibility'
import type { CoverageResult, SkillCoverage } from './coverage'
import { BAND_LABELS, bandOf, matchScore, profileFit, scoreGain } from './match'

const skill = (name: string, kind: 'required' | 'preferred', found: boolean): SkillCoverage => ({
  name,
  kind,
  found,
  postingEvidence: { text: `${name} experience`, source: 'job_description', location: 'Requirements' },
  resumeEvidence: [],
})

/** Coverage with `rf` of `rt` required skills and `pf` of `pt` preferred skills found. */
function coverage(rf: number, rt: number, pf: number, pt: number): CoverageResult {
  const tier = (kind: 'required' | 'preferred', found: number, total: number) => ({
    found: Array.from({ length: found }, (_, i) => skill(`${kind}-${i}`, kind, true)),
    missing: Array.from({ length: total - found }, (_, i) => skill(`${kind}-missing-${i}`, kind, false)),
  })
  return { tiers: { required: tier('required', rf, rt), preferred: tier('preferred', pf, pt) }, mentioned: [], hasPostingSkills: rt + pt > 0 }
}

describe('matchScore', () => {
  it('weights required skills twice: 7 of 15 required and 1 of 3 preferred is 45%', () => {
    expect(matchScore(coverage(7, 15, 1, 3))).toEqual({
      percent: 45,
      band: 'partial',
      required: { found: 7, total: 15 },
      preferred: { found: 1, total: 3 },
    })
  })

  it('scores required-only and preferred-only postings', () => {
    expect(matchScore(coverage(3, 4, 0, 0))?.percent).toBe(75)
    expect(matchScore(coverage(0, 0, 1, 2))?.percent).toBe(50)
  })

  it('gives 100% when every skill is found and 0% when none are', () => {
    expect(matchScore(coverage(4, 4, 2, 2))?.percent).toBe(100)
    expect(matchScore(coverage(0, 4, 0, 2))?.percent).toBe(0)
  })

  it('has no score when the posting counts no skills', () => {
    expect(matchScore(coverage(0, 0, 0, 0))).toBeNull()
  })
})

describe('bandOf', () => {
  it.each([
    [100, 'Strong match'],
    [80, 'Strong match'],
    [79, 'Good foundation'],
    [60, 'Good foundation'],
    [59, 'Partial match'],
    [40, 'Partial match'],
    [39, 'Needs work'],
    [0, 'Needs work'],
  ])('%i%% -> %s', (percent, label) => {
    expect(BAND_LABELS[bandOf(percent)]).toBe(label)
  })
})

describe('scoreGain', () => {
  const cov = coverage(7, 15, 1, 3)

  it('is the exact rise in the shown percentage for a missing skill', () => {
    // (2*8 + 1) / 33 = 52% (from 45%), and (2*7 + 2) / 33 = 48%.
    expect(scoreGain(cov, 'required-missing-0')).toBe(7)
    expect(scoreGain(cov, 'preferred-missing-0')).toBe(3)
  })

  it('adds up several skills at once, counting each skill once', () => {
    // (2*9 + 2) / 33 = 61%.
    expect(scoreGain(cov, ['required-missing-0', 'required-missing-1', 'preferred-missing-0', 'required-missing-0'])).toBe(16)
    expect(scoreGain(cov, [])).toBe(0)
  })

  it('is zero for a skill that is already found or not counted', () => {
    expect(scoreGain(cov, 'required-0')).toBe(0)
    expect(scoreGain(cov, 'Cobol')).toBe(0)
    expect(scoreGain(coverage(0, 0, 0, 0), 'Cobol')).toBe(0)
  })
})

describe('profileFit', () => {
  const row = (category: RequirementResult['category'], status: RequirementResult['status']): RequirementResult => ({
    id: `${category}-${status}`,
    category,
    label: category,
    kind: 'required',
    status,
    reasoning: '',
    evidence: [],
  })

  it('counts met degree, field, graduation, GPA, and experience rows only', () => {
    expect(
      profileFit([
        row('education', 'met'),
        row('field_of_study', 'potential_gap'),
        row('graduation', 'met'),
        row('gpa', 'unknown'),
        row('experience', 'not_met'),
        row('skills', 'met'),
        row('authorization', 'met'),
      ]),
    ).toEqual({ found: 2, total: 5 })
  })

  it('is null when the posting states none of them', () => {
    expect(profileFit([row('skills', 'met'), row('authorization', 'unknown')])).toBeNull()
  })
})
