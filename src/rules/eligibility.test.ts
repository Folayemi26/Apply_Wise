import { describe, expect, it } from 'vitest'
import type { EligibilityResult, RequirementStatus } from '@/domain/eligibility'
import type { JobExtraction } from '@/domain/job'
import { emptyProfile, type Profile } from '@/domain/profile'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { type FixtureName, loadFixture, renderAshbyTemplate } from '@/test/fixtures'
import { assessEligibility } from './eligibility'
import { assessSponsorship } from './sponsorship'

function extract(name: FixtureName): JobExtraction {
  const { href } = loadFixture(name)
  if (name === 'ashby-research') renderAshbyTemplate()
  return buildJobExtraction(capturePage(document, href, true))
}

const profile = (partial: Partial<Profile>): Profile => ({ ...emptyProfile, ...partial })

function assess(name: FixtureName, partial: Partial<Profile>) {
  const job = extract(name)
  return assessEligibility(job, profile(partial), assessSponsorship(job))
}

const statuses = (result: EligibilityResult): Record<string, RequirementStatus> =>
  Object.fromEntries(result.results.map((r) => [r.id, r.status]))

/** A student who matches the Greenhouse internship on everything but authorization. */
const strongStudent: Partial<Profile> = {
  degreeLevel: 'bachelor',
  currentlyEnrolled: true,
  fieldsOfStudy: ['Computer Science'],
  graduation: '2028-05',
  gpa: { value: 3.6, scale: 4 },
  skills: ['Python', 'Java', 'C++', 'Linux', 'Git', 'Docker', 'Kubernetes', 'Distributed Systems'],
}

describe('assessEligibility: fixtures', () => {
  it('Greenhouse, F-1 on CPT: academics met, CPT excluded, so a required item is not met', () => {
    const result = assess('greenhouse-intern', { ...strongStudent, workAuthorization: 'f1_cpt_opt' })
    expect(statuses(result)).toEqual({
      education: 'met',
      field_of_study: 'met',
      graduation: 'met',
      gpa: 'met',
      'skills-required': 'met',
      'skills-preferred': 'met',
      'auth-sponsorship': 'potential_gap',
      'auth-current': 'unknown',
      'auth-cpt': 'not_met',
    })
    expect(result.recommendation).toBe('not_met')
    const cpt = result.results.find((r) => r.id === 'auth-cpt')!
    expect(cpt.evidence[0]).toMatchObject({ text: 'This position is not eligible for CPT.', source: 'job_description' })
    expect(cpt.evidence.at(-1)).toMatchObject({ source: 'profile', text: 'Work authorization: F-1 student (CPT or OPT)' })
  })

  it('Greenhouse, U.S. citizen with every skill: meets stated requirements, no sponsorship row', () => {
    const result = assess('greenhouse-intern', { ...strongStudent, workAuthorization: 'citizen' })
    expect(result.recommendation).toBe('meets')
    expect(statuses(result)['auth-current']).toBe('met')
    expect(statuses(result)['auth-sponsorship']).toBeUndefined()
  })

  it('Greenhouse: graduating outside the window is not met', () => {
    const result = assess('greenhouse-intern', { ...strongStudent, graduation: '2026-05', workAuthorization: 'citizen' })
    expect(statuses(result).graduation).toBe('not_met')
    expect(result.results.find((r) => r.id === 'graduation')?.reasoning).toMatch(/outside the posting's window/)
    expect(result.recommendation).toBe('not_met')
  })

  it('Greenhouse: missing skills are a possible gap, never "doesn\'t meet"', () => {
    const result = assess('greenhouse-intern', { ...strongStudent, skills: ['Python'], workAuthorization: 'citizen' })
    expect(statuses(result)['skills-required']).toBe('potential_gap')
    expect(result.results.find((r) => r.id === 'skills-required')?.reasoning).toMatch(/Not in your profile: Java, C\+\+, Linux, Git/)
    expect(result.recommendation).toBe('possible_gaps')
  })

  it('Greenhouse: unrecognized profile skills are saved but never matched', () => {
    const result = assess('greenhouse-intern', { ...strongStudent, skills: ['Python', 'Wound care', 'java-ish'], workAuthorization: 'citizen' })
    expect(result.results.find((r) => r.id === 'skills-required')?.reasoning).toMatch(/Not in your profile: Java, C\+\+, Linux, Git/)
  })

  it('Lever, F-1 on STEM OPT: sponsorship available and STEM OPT accepted', () => {
    const result = assess('lever-newgrad', { degreeLevel: 'bachelor', workAuthorization: 'f1_stem_opt' })
    expect(statuses(result)).toMatchObject({ 'auth-sponsorship': 'met', 'auth-stem-opt': 'met', education: 'met' })
    expect(statuses(result)['auth-cpt']).toBeUndefined() // CPT isn't relevant to a STEM OPT applicant
  })

  it('Lever: too little experience for a preferred item is a gap, not disqualifying', () => {
    const result = assess('lever-newgrad', { yearsExperience: 0 })
    const experience = result.results.find((r) => r.id === 'experience')!
    expect(experience).toMatchObject({ kind: 'preferred', status: 'potential_gap' })
    expect(experience.reasoning).toMatch(/listed as preferred, not required/)
  })

  it('Ashby, F-1 student: citizenship and permanent authorization not met; export control a possible gap', () => {
    const result = assess('ashby-research', { workAuthorization: 'f1_cpt_opt' })
    expect(statuses(result)).toMatchObject({ 'auth-citizenship': 'not_met', 'auth-permanent': 'not_met', 'auth-export': 'potential_gap' })
    expect(result.recommendation).toBe('not_met')
  })

  it('Ashby, permanent resident: citizenship, permanent authorization, and export control met', () => {
    const result = assess('ashby-research', { workAuthorization: 'permanent_resident' })
    expect(statuses(result)).toMatchObject({ 'auth-citizenship': 'met', 'auth-permanent': 'met', 'auth-export': 'met' })
  })

  it('Workday, H-1B holder: the posting will not sponsor, so not met', () => {
    const result = assess('workday-job', { workAuthorization: 'h1b' })
    expect(statuses(result)['auth-sponsorship']).toBe('not_met')
  })

  it('Generic posting: current authorization required and the applicant needs sponsorship', () => {
    const result = assess('generic-careers', { workAuthorization: 'needs_sponsorship_other' })
    expect(statuses(result)).toMatchObject({ 'auth-current': 'not_met', 'auth-sponsorship': 'unknown' })
  })
})

describe('assessEligibility: rules', () => {
  it('converts GPA to the posting scale', () => {
    const above = assess('greenhouse-intern', { gpa: { value: 4.5, scale: 5 } }) // 3.6 on a 4.0 scale
    expect(statuses(above).gpa).toBe('met')
    expect(above.results.find((r) => r.id === 'gpa')?.reasoning).toMatch(/3\.60 on the posting's 4\.0 scale/)
    expect(statuses(assess('greenhouse-intern', { gpa: { value: 3.5, scale: 5 } })).gpa).toBe('not_met') // 2.8
    expect(statuses(assess('greenhouse-intern', { gpa: { value: 3, scale: 4 } })).gpa).toBe('met') // exactly the minimum
  })

  it('uses the lowest degree level listed as the minimum, and checks enrollment', () => {
    expect(statuses(assess('greenhouse-intern', { degreeLevel: 'master', currentlyEnrolled: true })).education).toBe('met')
    expect(statuses(assess('greenhouse-intern', { degreeLevel: 'associate', currentlyEnrolled: true })).education).toBe('not_met')
    expect(statuses(assess('greenhouse-intern', { degreeLevel: 'bachelor', currentlyEnrolled: false })).education).toBe('not_met')
    expect(statuses(assess('greenhouse-intern', { degreeLevel: 'bachelor' })).education).toBe('unknown') // enrollment not given
  })

  it('treats an unmatched field of study as a possible gap', () => {
    expect(statuses(assess('greenhouse-intern', { fieldsOfStudy: ['Biology'] })).field_of_study).toBe('potential_gap')
    expect(statuses(assess('greenhouse-intern', { fieldsOfStudy: ['computer engineering'] })).field_of_study).toBe('met')
  })

  it('never guesses: missing profile values are unknown', () => {
    const result = assess('greenhouse-intern', { skills: ['Python'] })
    expect(statuses(result)).toMatchObject({ education: 'unknown', graduation: 'unknown', gpa: 'unknown', 'auth-status': 'unknown' })
    expect(result.recommendation).toBe('possible_gaps')
  })

  it('says "not enough information" when nothing required could be checked', () => {
    expect(assess('greenhouse-intern', {}).recommendation).toBe('insufficient')
    expect(assess('lever-newgrad', { workAuthorization: 'citizen' }).recommendation).toBe('insufficient')
  })

  it('only creates rows for requirements the posting states', () => {
    const result = assess('linkedin-job', { ...strongStudent, workAuthorization: 'citizen' })
    expect(result.results.map((r) => r.category)).not.toContain('education')
    expect(result.results.map((r) => r.category)).not.toContain('authorization')
  })

  it('uses the assessment it is given, so verified AI signals count', () => {
    const job = extract('generic-careers')
    const rules = assessSponsorship(job)
    const withAi = { ...rules, futureSponsorship: { status: 'permitted' as const, evidence: [], method: 'ai' as const } }
    const result = assessEligibility(job, profile({ workAuthorization: 'h1b' }), withAi)
    expect(statuses(result)['auth-sponsorship']).toBe('met')
  })
})
