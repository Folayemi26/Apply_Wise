import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { JobExtractionSchema, PageSnapshotSchema } from '@/domain/job'
import { loadHtml } from '@/test/fixtures'
import { buildJobExtraction } from './analyze'
import { capturePage } from './capture'
import { readItem, statesRequirement } from './requirements'
import { classifySection } from './sections'

const DIR = path.resolve(import.meta.dirname, '../../fixtures/pages/requirements')

function extractHtml(html: string, href = 'https://careers.example.com/jobs/1') {
  loadHtml(html, href)
  return JobExtractionSchema.parse(buildJobExtraction(PageSnapshotSchema.parse(capturePage(document, href, true))))
}
const extract = (file: string) => extractHtml(readFileSync(path.join(DIR, `${file}.html`), 'utf8'), `https://careers.example.com/jobs/${file}`)

/** Qualifications as `kind: text`, the way a reviewer reads them. */
const listed = (job: ReturnType<typeof extract>) => job.qualifications.map((q) => `${q.kind}: ${q.text}`)
const where = (job: ReturnType<typeof extract>) => [...new Set(job.qualifications.map((q) => q.evidence.location))]

describe('section headings', () => {
  it.each([
    // Requirements under headings that don't say "requirements".
    ['About you', 'required'],
    ['What you bring', 'required'],
    ["What you'll bring", 'required'],
    ['What you will bring', 'required'],
    ['Skills you will need', 'required'],
    ['Your background', 'required'],
    ['Your profile', 'required'],
    ['Is this you?', 'required'],
    ["You'll thrive if", 'required'],
    ['What we look for', 'required'],
    ['To be successful', 'required'],
    ["We'd love to hear from you if", 'required'],
    ['Required', 'required'],
    ['Education', 'required'],
    ['Requirements for the role', 'required'],
    ['Who you are', 'required'],
    ['Must haves', 'required'],
    ['Ideally', 'preferred'],
    ['Ideally, you have', 'preferred'],
    ['Bonus points', 'preferred'],
    ['What we hope you have:', 'preferred'],
    ["We hope you'll bring", 'preferred'],
    // Not the candidate.
    ["What's in it for you", 'benefits'],
    ["What you'll get", 'benefits'],
    ["Why you'll love working here:", 'benefits'],
    ['Why you’ll love working here', 'benefits'],
    ["What you'll do", 'responsibilities'],
    ["You'll be responsible for", 'responsibilities'],
    ['About the internship', 'responsibilities'],
    ['About Acme', 'about'],
    ['About Us', 'about'],
    // Unclear on their own: read from the wording of the items.
    ['For you', 'other'],
    ['You', 'other'],
    ['You will:', 'other'],
    ['Tech stack', 'other'],
  ])('%s -> %s', (heading, kind) => {
    expect(classifySection(heading)).toBe(kind)
  })
})

describe('reading wording', () => {
  it.each([
    ['2+ years of experience in an analytics role', 'requirement'],
    ["Bachelor's degree in marketing", 'requirement'],
    ["You're comfortable with Canva", 'requirement'],
    ['Have written production code in Go', 'requirement'],
    ['React and TypeScript', 'skill'],
    ['Build dashboards for clinic managers', 'duty'],
    ['You will travel to customer sites', 'duty'],
    ['Health, dental, and vision insurance', 'benefit'],
    ['Great health insurance', 'benefit'],
    ['Excellent parental leave', 'benefit'],
    ['Familiarity with healthcare data', 'requirement'],
    ['Proficiency in Excel', 'requirement'],
    ['Fluency in Spanish', 'requirement'],
    ['No prior experience is required', 'neutral'],
  ])('%s -> %s', (text, kind) => {
    expect(readItem(text)).toBe(kind)
  })

  it('finds sentences that state a requirement, and not their look-alikes', () => {
    for (const sentence of [
      "Candidates must have a bachelor's degree in economics.",
      'You have 2+ years of experience building financial models.',
      "You'll need at least 3 years of experience in B2B sales.",
      'The ideal candidate has sold to manufacturers before.',
      'Experience with Python is a plus.',
      'Requirements: Python and SQL.',
    ]) expect(statesRequirement(sentence), sentence).toBe(true)

    for (const sentence of [
      'All qualified applicants must receive consideration without regard to race.',
      'Candidates who need a reasonable accommodation must be able to request one at any stage.',
      'You will mentor interns who are currently pursuing a degree in engineering.',
      'No prior energy-industry experience is required.',
      'To apply, submit your resume by April 15.',
      'You will travel to customer sites about twice a month.',
      'We are a team of 60 based in Minneapolis.',
    ]) expect(statesRequirement(sentence), sentence).toBe(false)
  })
})

describe('postings without a "Requirements" heading', () => {
  it('"For you": requirements, while "What\'s in it for you" stays perks', () => {
    const job = extract('for-you')
    expect(listed(job)).toEqual([
      'required: 2+ years of experience in an analytics role',
      'required: Strong SQL and comfort with spreadsheets',
      'required: Experience with Tableau or Looker',
      'required: Clear written communication',
      'preferred: Familiarity with healthcare data is a plus',
    ])
    expect(where(job)).toEqual(['Section "For you" (read as requirements from its wording)'])
    expect(job.responsibilities.map((r) => r.text)).toHaveLength(3)
    expect(job.experience.value).toEqual({ minYears: 2, kind: 'required' })
    expect(job.missing).not.toContain('Qualifications section')
  })

  it('plain unstyled lines: "You" is requirements, "You will" is duties', () => {
    const job = extract('you-plain-lines')
    expect(listed(job)).toEqual([
      'required: Have a degree in computer science or equivalent practical experience',
      'required: Have written production code in Go, Java, or Python',
      'required: Understand relational databases and can write SQL',
      'required: Care about correctness when money is involved',
    ])
    expect(where(job)).toEqual(['Section "You" (read as requirements from its wording)'])
    expect(job.responsibilities.map((r) => r.text)).toEqual([
      'Ship features in our Go services',
      'Review pull requests from teammates',
      'Join the on-call rotation after your first three months',
    ])
  })

  it('bold paragraph titles: "About you", "Required", "Ideally", "Education", but not "About Brightline"', () => {
    const job = extract('about-you')
    expect(listed(job)).toEqual([
      "required: You've run social media accounts for a brand or organization",
      'required: You write clean, upbeat copy and catch typos',
      "required: You're comfortable with Canva and Google Analytics",
      'required: 1–2 years of marketing experience, including internships',
      "required: A valid driver's license for trips to store events",
      'preferred: Photography or video editing skills',
      'preferred: A love of the outdoors',
      "required: Bachelor's degree in marketing, communications, or a related field",
    ])
    expect(job.education.value).toMatchObject({ levels: ['bachelor'], fields: ['marketing', 'communications'] })
  })

  it('no headings at all: requirement sentences and a requirement list, but not the company, duties, or pay', () => {
    const job = extract('no-headings')
    expect(listed(job)).toEqual([
      "required: Candidates must have a bachelor's degree in economics, finance, engineering, or a related field.",
      'required: You have 2+ years of experience building financial models in Excel.',
      'preferred: Experience with Python is a plus.',
      'required: Strong attention to detail',
      'required: Ability to explain technical findings to non-experts',
      'required: Comfort presenting to small groups',
    ])
    expect(where(job)).toEqual([
      'Page content (no requirements heading; read from its wording)',
      'Page content (a list read as requirements from its wording)',
    ])
    expect(job.responsibilities.map((r) => r.text)).toEqual(['Track monthly wholesale prices', 'Prepare short memos for city partners'])
    expect(job.education.value).toMatchObject({ levels: ['bachelor'] })
    expect(job.experience.value).toEqual({ minYears: 2, kind: 'required' })
  })

  it('inline labels: each sentence after "Requirements:" and "Nice to have:", nothing from "Benefits:"', () => {
    const job = extract('inline-labels')
    expect(listed(job)).toEqual([
      'required: Currently pursuing a degree in supply chain, business, or engineering.',
      'required: Proficiency in Excel.',
      'preferred: Experience with SQL.',
    ])
    expect(where(job)).toEqual(['Section "Requirements"', 'Section "Nice to have"'])
    expect(job.education.value).toMatchObject({ currentlyEnrolled: true })
  })

  it('bold labels with line-break bullets', () => {
    const job = extract('br-bullets')
    expect(listed(job)).toEqual([
      'required: 1+ years of customer-facing experience',
      'required: Excellent phone manner and patience',
      'required: Comfort learning new software quickly',
      'preferred: Spanish fluency preferred',
    ])
    expect(where(job)).toEqual(['Section "What you bring"'])
    expect(job.responsibilities).toHaveLength(3)
  })

  it('an unfamiliar heading over a requirement list counts; a "Tech stack" list of tools does not', () => {
    const job = extract('unknown-heading')
    expect(listed(job)).toEqual([
      'required: 3+ years of professional frontend experience',
      'required: Deep knowledge of React and TypeScript',
      'required: Experience writing accessible interfaces',
      'required: A portfolio or GitHub profile we can look at',
    ])
    expect(where(job)).toEqual(['Section "The person we have in mind" (read as requirements from its wording)'])
  })

  it('requirement sentences inside "About the role" and "The team" paragraphs', () => {
    const job = extract('role-paragraph')
    expect(listed(job)).toEqual([
      "required: You'll need at least 3 years of experience in B2B sales.",
      'required: Experience closing deals above $50,000',
      'required: Comfortable with Salesforce',
      'required: The ideal candidate has sold to manufacturing or logistics companies before.',
    ])
    expect(where(job)).toEqual([
      'Section "About the role" (requirement wording)',
      'Section "Who you are"',
      'Section "The team" (requirement wording)',
    ])
    expect(job.experience.value).toEqual({ minYears: 3, kind: 'required' })
  })

  it('a "For you" heading over perks or duties is not read as requirements', () => {
    const job = extractHtml(`<!doctype html><html><head><title>Barista</title></head><body><main><article>
      <h1>Barista</h1>
      <p>Copperleaf Coffee roasts in small batches and runs three cafes in Portland, Oregon, where our regulars know us by name.</p>
      <h3>For you</h3><ul><li>Free drinks on every shift</li><li>Paid time off after 90 days</li><li>Health insurance for part-time staff</li></ul>
      <h3>You</h3><ul><li>Prepare espresso drinks to our recipes</li><li>Keep the bar clean and stocked</li><li>Greet regulars by name</li></ul>
    </article></main></body></html>`)
    expect(job.qualifications).toEqual([])
    expect(job.responsibilities.map((r) => r.text)).toEqual([
      'Prepare espresso drinks to our recipes',
      'Keep the bar clean and stocked',
      'Greet regulars by name',
    ])
  })

  it('a "You" heading over soft items, or a single item, still reads as the candidate', () => {
    const job = extractHtml(`<!doctype html><html><head><title>Barista</title></head><body><main><article>
      <h1>Barista</h1>
      <p>Copperleaf Coffee roasts in small batches and runs three cafes in Portland, Oregon, where our regulars know us by name.</p>
      <p>Each cafe has a crew of eight, and we train every new barista on our recipes during their first two weeks.</p>
      <h3>You</h3><ul><li>A team player who stays calm during the morning rush</li><li>Someone who loves coffee</li></ul>
      <h3>For you</h3><ul><li>Available to work weekends</li></ul>
    </article></main></body></html>`)
    expect(listed(job)).toEqual([
      'required: A team player who stays calm during the morning rush',
      'required: Someone who loves coffee',
      'required: Available to work weekends',
    ])
  })

  it("doesn't read the job title as a section heading", () => {
    const job = extractHtml(`<!doctype html><html><head><title>Customer Experience Specialist</title></head><body><main><article>
      <h1>Customer Experience Specialist</h1>
      <p>Harborview Hotels runs twelve boutique hotels on the Maine coast and welcomes guests from around the world every summer season.</p>
      <p>Our guest services team answers calls, plans itineraries, and handles special requests for weddings and reunions.</p>
      <h2>What you'll do</h2><ul><li>Answer guest calls and emails</li><li>Plan custom itineraries</li></ul>
    </article></main></body></html>`)
    expect(job.qualifications).toEqual([])
    expect(job.missing).toContain('Qualifications section')
  })

  it('every quote is text from the page', () => {
    for (const file of ['for-you', 'you-plain-lines', 'about-you', 'no-headings', 'inline-labels', 'br-bullets', 'unknown-heading', 'role-paragraph']) {
      const job = extract(file)
      const page = document.body.textContent!.replace(/\s+/g, ' ')
      for (const q of job.qualifications) expect(page, `${file}: ${q.text}`).toContain(q.evidence.text)
    }
  })
})

describe('a Greenhouse posting with "What we hope you have" and a self-identification form', () => {
  const html = readFileSync(path.resolve(import.meta.dirname, '../../fixtures/pages/forms/greenhouse-self-id.html'), 'utf8')
  const job = extractHtml(html, 'https://job-boards.greenhouse.io/harborlightfund/jobs/5550001')

  it('reads "What we hope you have" as preferred and the perks as neither', () => {
    expect(listed(job)).toEqual([
      "required: A bachelor's degree in Computer Science or a related field, completed by June 2027",
      'required: Experience writing production-quality code in Python or TypeScript',
      'required: Clear communication skills and a collaborative approach',
      'preferred: Exposure to cloud platforms, distributed systems, or event-driven architectures',
      'preferred: Experience with relational or NoSQL databases, API design, or CI/CD pipelines',
      'preferred: Interest in LLMs or applying AI to practical problems',
    ])
  })

  it('reads the unmarked and voluntary questions as not required', () => {
    expect(job.applicationForm!.map((field) => `${field.label}: ${field.required}`)).toEqual([
      'LinkedIn Profile*: required',
      'Website: optional',
      'Do you require any employment authorization sponsorship now or in the future?*: required',
      "Can you share a time when you've helped someone recently, big or small?: optional",
      'What is your gender?: optional',
      'What is your ethnicity?: optional',
      'Veteran Status: optional',
      'I have a physical disability: optional',
    ])
    // Nothing the applicant entered is captured.
    expect(JSON.stringify(job.applicationForm)).not.toMatch(/Ada|linkedin\.com/)
  })
})
