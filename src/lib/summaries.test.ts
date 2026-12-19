import { describe, expect, it } from 'vitest'
import type { Evidence } from '@/domain/evidence'
import type { JobExtraction } from '@/domain/job'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { type FixtureName, loadFixture, renderAshbyTemplate } from '@/test/fixtures'
import { authorizationPill, checklistItems, composeBrief, detailsFound, popupInsights } from './summaries'

function extract(name: FixtureName): JobExtraction {
  const { href } = loadFixture(name)
  if (name === 'ashby-research') renderAshbyTemplate()
  return buildJobExtraction(capturePage(document, href, true))
}

const statement = (text: string, source: Evidence['source'] = 'job_description'): Evidence => ({
  text,
  source,
  location: 'Section "Work authorization"',
})

function withStatements(job: JobExtraction, statements: Evidence[]): JobExtraction {
  return { ...job, authorizationStatements: statements }
}

describe('composeBrief', () => {
  it('composes a sentence from found fields only, with evidence', () => {
    const brief = composeBrief(extract('greenhouse-intern'))
    expect(brief.text).toBe(
      'Northwind Robotics is hiring a Software Engineering Intern, Summer 2027 in Boston, MA (Hybrid). The posted pay is $45 - $52 per hour, and applications are due Jan 31, 2027.',
    )
    expect(brief.highlight).toBe('Software Engineering Intern, Summer 2027')
    expect(brief.status).toBe('found')
    expect(brief.evidence.length).toBeGreaterThanOrEqual(5)
  })

  it('leaves out what the posting does not state', () => {
    const brief = composeBrief(extract('generic-careers'))
    expect(brief.text).toBe('Maple & Finch is hiring a Product Design Intern. The deadline needs verification.')
    expect(brief.text).not.toMatch(/pay|\$/)
  })

  it('adds employment type and arrangement only when the title and location do not say them', () => {
    expect(composeBrief(extract('lever-newgrad')).text).toBe(
      'Harbor Analytics is hiring a Data Analyst, New Grad 2027 in New York, NY. Full-time, on-site. The posted pay is $85,000 - $95,000 per year.',
    )
  })

  it('says so when there is no title', () => {
    const job = extract('lever-newgrad')
    const brief = composeBrief({ ...job, title: { ...job.title, value: null, status: 'not_found', evidence: [] } })
    expect(brief).toMatchObject({ status: 'not_found', highlight: null, evidence: [] })
  })
})

describe('detailsFound', () => {
  it('counts core posting details and lists the missing ones', () => {
    expect(detailsFound(extract('greenhouse-intern'))).toEqual({ found: 8, total: 8, missing: [] })
    expect(detailsFound(extract('generic-careers'))).toEqual({
      found: 4,
      total: 8,
      missing: ['Location', 'Work arrangement', 'Application deadline', 'Pay'],
    })
  })
})

describe('authorizationPill', () => {
  it('uses the explicit category from the sponsorship engine', () => {
    const greenhouse = authorizationPill(extract('greenhouse-intern'))
    expect(greenhouse).toMatchObject({ status: 'unavailable', label: 'Sponsorship explicitly unavailable' })
    expect(greenhouse.evidence[0]?.text).toMatch(/unable to sponsor/)

    expect(authorizationPill(extract('lever-newgrad')).label).toBe('Sponsorship explicitly available')
    expect(authorizationPill(extract('workday-job')).status).toBe('unavailable')
    expect(authorizationPill(extract('ashby-research')).label).toBe('Authorization restrictions present')
  })

  it('keeps a generic authorization requirement unclear', () => {
    const generic = authorizationPill(extract('generic-careers'))
    expect(generic).toMatchObject({ status: 'unclear', label: 'Sponsorship not specified' })
    expect(generic.description).toMatch(/Current work authorization is required/)
  })

  it('does not treat keywords, questions, or CPT-only rules as a sponsorship policy', () => {
    const job = extract('generic-careers')
    for (const text of [
      'Our team includes H-1B holders from around the world.',
      'Visa questions? Email our recruiting team.',
      'Will you now or in the future require sponsorship?',
      'We will work with candidates who require reasonable accommodations and employment authorization.',
    ]) {
      expect(authorizationPill(withStatements(job, [statement(text)])).status, text).toBe('unclear')
    }
    expect(authorizationPill(withStatements(job, [statement('This position is not eligible for CPT.')])).status).toBe(
      'restrictions',
    )
    const formQuestion = statement('Will you require visa sponsorship to work for us?*', 'application_form')
    expect(authorizationPill(withStatements(job, [formQuestion])).status).toBe('unclear')
  })

  it('needs verification when the posting contradicts itself', () => {
    const job = withStatements(extract('generic-careers'), [
      statement('Visa sponsorship is available.'),
      statement('We do not sponsor visas.'),
    ])
    expect(authorizationPill(job)).toMatchObject({ status: 'needs_verification', label: 'Needs verification' })
  })

  it('says nothing was specified when there is no relevant language', () => {
    expect(authorizationPill(extract('linkedin-job'))).toMatchObject({ status: 'unclear', evidence: [] })
  })

  it('cannot verify an incomplete extraction', () => {
    const job = extract('linkedin-job')
    expect(authorizationPill({ ...job, ready: false }).status).toBe('unable_to_verify')
    expect(authorizationPill({ ...job, missing: ['Job description'] }).status).toBe('unable_to_verify')
    expect(authorizationPill(null).status).toBe('unable_to_verify')
  })
})

describe('popupInsights', () => {
  it('summarises requirements, deadline, and items to verify', () => {
    const [requirements, deadline, verify] = popupInsights(extract('greenhouse-intern'))
    expect(requirements).toMatchObject({ title: '5 required qualifications', text: 'Python, Java, C++ +2', status: 'found' })
    expect(requirements!.evidence).toHaveLength(3)
    expect(deadline).toMatchObject({ title: 'Apply by Jan 31, 2027', status: 'found' })
    expect(verify).toMatchObject({ title: 'Nothing to verify', status: 'found' })
  })

  it('flags missing and ambiguous details', () => {
    const [, deadline, verify] = popupInsights(extract('generic-careers'))
    expect(deadline).toMatchObject({ title: 'Deadline needs verification', status: 'needs_verification' })
    expect(verify).toMatchObject({ title: '4 items to verify', text: 'Location, Work arrangement +2', status: 'needs_verification' })
  })

  it('handles postings without a requirements section or deadline', () => {
    const job = extract('lever-newgrad')
    const [requirements, deadline] = popupInsights({ ...job, qualifications: [] })
    expect(requirements).toMatchObject({ title: 'No requirements section found', status: 'not_found' })
    expect(deadline).toMatchObject({ title: 'No deadline stated', status: 'not_found' })
  })
})

describe('checklistItems', () => {
  it('lists real application materials from the form and the posting', () => {
    const items = checklistItems(extract('greenhouse-intern'))
    expect(items.map((item) => [item.title, item.kind, item.requirement, item.detail])).toEqual([
      ['Resume/CV', 'upload', 'required', 'Accepts PDF, DOC, DOCX'],
      ['Unofficial Transcript', 'upload', 'required', 'Accepts PDF'],
      ['Cover Letter', 'upload', 'optional', 'File upload'],
      ['LinkedIn Profile', 'link', 'optional', 'Link'],
      ['GitHub or portfolio URL', 'link', 'optional', 'Link'],
      ['Are you legally authorized to work in the United States?', 'authorization', 'required', 'Answer options: Yes / No'],
      [
        'Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?',
        'authorization',
        'required',
        'Answer options: Yes / No',
      ],
      ['Why are you interested in Northwind Robotics?', 'written', 'required', '250-word limit'],
      ['Which office would you prefer?', 'question', 'optional', 'Options: Boston / Remote'],
    ])
  })

  it('falls back to materials the posting asks for when there is no form', () => {
    const items = checklistItems(extract('generic-careers'))
    expect(items.map((item) => [item.title, item.requirement])).toEqual([
      ['Resume', 'unknown'],
      ['Cover letter', 'unknown'],
      ['Portfolio', 'unknown'],
    ])
    expect(items[0]!.evidence.text).toMatch(/^Apply by March 1 with your resume/)
  })
})
