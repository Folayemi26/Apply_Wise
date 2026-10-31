import { describe, expect, it } from 'vitest'
import type { Evidence } from '@/domain/evidence'
import type { JobExtraction } from '@/domain/job'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { type FixtureName, loadFixture, renderAshbyTemplate } from '@/test/fixtures'
import { assessSponsorship } from './sponsorship'

function extract(name: FixtureName): JobExtraction {
  const { href } = loadFixture(name)
  if (name === 'ashby-research') renderAshbyTemplate()
  return buildJobExtraction(capturePage(document, href, true))
}

const say = (text: string, source: Evidence['source'] = 'job_description'): Evidence => ({ text, source, location: 'test' })

function assess(...sentences: (string | Evidence)[]) {
  const job = extract('linkedin-job') // no authorization language of its own
  return assessSponsorship({
    ...job,
    authorizationStatements: sentences.map((s) => (typeof s === 'string' ? say(s) : s)),
  })
}

describe('fixtures', () => {
  it('Greenhouse: sponsorship explicitly unavailable, CPT excluded, current authorization required', () => {
    const a = assessSponsorship(extract('greenhouse-intern'))
    expect(a.category).toBe('unavailable')
    expect(a.categoryEvidence[0]?.text).toMatch(/unable to sponsor or take over sponsorship/)
    expect(a.futureSponsorship.status).toBe('prohibited')
    expect(a.h1b.status).toBe('does_not_sponsor')
    expect(a.currentAuthorization.status).toBe('required')
    expect(a.cpt).toMatchObject({ status: 'excluded', evidence: [{ text: 'This position is not eligible for CPT.' }] })
    expect(a.opt.status).toBe('not_mentioned')
    expect(a.citizenship.status).toBe('not_stated')
    expect(a.screeningQuestions).toHaveLength(2)
  })

  it('Lever: sponsorship available and STEM OPT supported, OPT itself not mentioned', () => {
    const a = assessSponsorship(extract('lever-newgrad'))
    expect(a.category).toBe('available')
    expect(a.h1b.status).toBe('sponsors')
    expect(a.stemOpt.status).toBe('accepted')
    expect(a.opt.status).toBe('not_mentioned')
    expect(a.futureSponsorship.status).toBe('permitted')
  })

  it('Ashby: authorization restrictions (citizens or permanent residents, export control)', () => {
    const a = assessSponsorship(extract('ashby-research'))
    expect(a.category).toBe('restrictions')
    expect(a.citizenship.status).toBe('citizens_or_permanent_residents')
    expect(a.permanentAuthorization.status).toBe('required')
    expect(a.exportControl.status).toBe('required')
    expect(a.futureSponsorship.status).toBe('unknown')
  })

  it('Workday: explicit refusal', () => {
    expect(assessSponsorship(extract('workday-job')).category).toBe('unavailable')
  })

  it('generic page: a plain "authorized to work" line leaves sponsorship unclear', () => {
    const a = assessSponsorship(extract('generic-careers'))
    expect(a.category).toBe('unclear')
    expect(a.currentAuthorization.status).toBe('required')
    expect(a.futureSponsorship.status).toBe('unknown')
  })

  it('LinkedIn: nothing stated', () => {
    const a = assessSponsorship(extract('linkedin-job'))
    expect(a).toMatchObject({ category: 'unclear', conflict: false, categoryEvidence: [] })
    expect(a.cpt.status).toBe('not_mentioned')
  })
})

describe('guardrails', () => {
  it('does not read a generic authorization requirement as "no sponsorship"', () => {
    const a = assess('Applicants must be legally authorized to work in the United States.')
    expect(a.category).toBe('unclear')
    expect(a.futureSponsorship.status).toBe('unknown')
  })

  it('never treats application questions as policy', () => {
    const a = assess(
      say('Will you now or in the future require sponsorship for employment visa status?', 'application_form'),
      'Do you require visa sponsorship?',
    )
    expect(a.category).toBe('unclear')
    expect(a.screeningQuestions).toHaveLength(2)
  })

  it('does not assume CPT or OPT is accepted when the posting is silent or vague', () => {
    expect(assess('We do not sponsor visas.').cpt.status).toBe('not_mentioned')
    expect(assess('Questions about CPT should go to your school.').cpt.status).toBe('mentioned')
  })

  it('flags contradictions as needing verification and shows every quote', () => {
    const a = assess('Visa sponsorship is available for this role.', 'We will not sponsor visas.')
    expect(a).toMatchObject({ category: 'unclear', conflict: true })
    expect(a.categoryEvidence).toHaveLength(2)
    expect(a.futureSponsorship.status).toBe('needs_verification')
  })

  it('does not treat company history or keywords as a policy', () => {
    expect(assess('Many of our engineers came to us on H-1B visas.').category).toBe('unclear')
    expect(assess('Our team includes former OPT students.').opt.status).toBe('mentioned')
  })
})

describe('explicit statements', () => {
  it.each([
    ['Candidates must be authorized to work without the need for current or future sponsorship.', 'unavailable'],
    ['No visa sponsorship is offered.', 'unavailable'],
    ['Sponsorship is not available for this role.', 'unavailable'],
    ['We will sponsor qualified candidates.', 'available'],
    ['Visa sponsorship is available.', 'available'],
    ['We are open to sponsorship for exceptional candidates.', 'available'],
  ])('%s -> %s', (text, category) => {
    expect(assess(text).category).toBe(category)
  })

  it.each([
    ['CPT and OPT students are welcome to apply.', 'accepted', 'accepted'],
    ['We cannot accept CPT or OPT for this role.', 'excluded', 'excluded'],
    ['This internship is not eligible for OPT.', 'not_mentioned', 'excluded'],
  ])('programs: %s', (text, cpt, opt) => {
    const a = assess(text)
    expect(a.cpt.status).toBe(cpt)
    expect(a.opt.status).toBe(opt)
  })

  it('reads citizenship-only and clearance requirements as restrictions', () => {
    const a = assess('Must be a U.S. citizen.', 'An active Secret clearance is required.')
    expect(a.category).toBe('restrictions')
    expect(a.citizenship.status).toBe('citizens_only')
    expect(a.clearance.status).toBe('required')
    expect(assess('A security clearance is a plus.').clearance.status).toBe('preferred')
  })
})

describe('incomplete extraction', () => {
  it('marks the assessment incomplete when the page was not ready', () => {
    const job = extract('generic-careers')
    expect(assessSponsorship({ ...job, ready: false }).incomplete).toBe(true)
    expect(assessSponsorship(job).incomplete).toBe(false)
  })
})
