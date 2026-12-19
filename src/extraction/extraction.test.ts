import { beforeEach, describe, expect, it } from 'vitest'
import type { Field } from '@/domain/evidence'
import { JobExtractionSchema, PageSnapshotSchema } from '@/domain/job'
import { FIXTURE_URLS, type FixtureName, loadFixture, renderAshbyTemplate } from '@/test/fixtures'
import { buildJobExtraction, looksLikeJobPosting } from './analyze'
import { capturePage, selectAdapter, waitForJobContent } from './capture'

function extract(name: FixtureName) {
  const { href } = loadFixture(name)
  if (name === 'ashby-research') renderAshbyTemplate()
  const snapshot = PageSnapshotSchema.parse(capturePage(document, href, true))
  return { snapshot, job: JobExtractionSchema.parse(buildJobExtraction(snapshot)) }
}

const pageText = () => document.documentElement.textContent!.replace(/\s+/g, ' ')

describe('page addresses', () => {
  it("ignores a canonical link that isn't a web address", () => {
    const { href } = loadFixture('greenhouse-intern')
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'chrome://settings']) {
      document.querySelector('link[rel="canonical"]')?.remove()
      document.head.insertAdjacentHTML('beforeend', `<link rel="canonical" href="${bad}">`)
      const snapshot = PageSnapshotSchema.parse(capturePage(document, href, true))
      expect(snapshot.canonicalUrl).toBe(href)
    }
  })

  it('rejects saved or scanned job data whose address is not http or https', () => {
    const { job } = extract('greenhouse-intern')
    expect(JobExtractionSchema.safeParse({ ...job, canonicalUrl: 'javascript:alert(1)' }).success).toBe(false)
    expect(JobExtractionSchema.safeParse({ ...job, url: 'file:///tmp/job.html' }).success).toBe(false)
  })
})

describe('Greenhouse adapter', () => {
  let job: ReturnType<typeof extract>['job']
  beforeEach(() => {
    job = extract('greenhouse-intern').job
  })

  it('detects the platform and header fields, preferring structured data over URL guesses', () => {
    expect(job.platform).toBe('greenhouse')
    expect(job.title.value).toBe('Software Engineering Intern, Summer 2027')
    expect(job.company).toMatchObject({ value: 'Northwind Robotics', method: 'structured_data' })
    expect(job.jobId.value).toBe('4810021')
    expect(job.canonicalUrl).toBe('https://job-boards.greenhouse.io/northwindrobotics/jobs/4810021')
    expect(job.location.value).toBe('Boston, MA (Hybrid)')
  })

  it('extracts internship logistics', () => {
    expect(job.employmentType.value).toBe('Internship')
    expect(job.workArrangement.value).toBe('hybrid')
    expect(job.startDate.value).toBe('June 2027')
    expect(job.duration.value).toBe('12 weeks')
    expect(job.deadline.value).toBe('2027-01-31')
    expect(job.salary.value).toEqual({ text: '$45 - $52', min: 45, max: 52, period: 'hour' })
  })

  it('extracts academic requirements', () => {
    expect(job.education.value).toEqual({
      levels: ['bachelor', 'master'],
      fields: ['Computer Science', 'Computer Engineering'],
      currentlyEnrolled: true,
    })
    expect(job.graduation.value).toEqual({ earliest: '2027-12', latest: '2028-06' })
    expect(job.gpa.value).toEqual({ minimum: 3, scale: 4, kind: 'required' })
  })

  it('separates required and preferred qualifications and skills', () => {
    const required = job.qualifications.filter((q) => q.kind === 'required').map((q) => q.text)
    const preferred = job.qualifications.filter((q) => q.kind === 'preferred').map((q) => q.text)
    expect(required).toHaveLength(5)
    expect(preferred).toEqual(['Experience with Docker or Kubernetes', 'Coursework in distributed systems or robotics'])
    const skills = Object.fromEntries(job.skills.map((s) => [s.name, s.kind]))
    expect(skills).toMatchObject({ Python: 'required', Java: 'required', 'C++': 'required', Docker: 'preferred', Kubernetes: 'preferred' })
    expect(job.responsibilities.map((r) => r.text)).toContain('Write unit tests and participate in code reviews')
  })

  it('collects work authorization statements from the posting and the form', () => {
    const statements = job.authorizationStatements.map((e) => `${e.source}: ${e.text}`)
    expect(statements).toEqual([
      'job_description: Candidates must be currently authorized to work in the United States.',
      'job_description: Northwind Robotics is unable to sponsor or take over sponsorship of an employment visa (for example, H-1B) now or in the future.',
      'job_description: This position is not eligible for CPT.',
      'application_form: Are you legally authorized to work in the United States?*',
      'application_form: Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?*',
    ])
  })

  it('reads application questions without values, contact fields, sensitive fields, or hidden fields', () => {
    const form = job.applicationForm!
    const labels = form.map((f) => f.label)
    expect(labels).toEqual([
      'Resume/CV*',
      'Unofficial Transcript*',
      'Cover Letter',
      'LinkedIn Profile',
      'GitHub or portfolio URL (optional)',
      'Are you legally authorized to work in the United States?*',
      'Will you now or in the future require sponsorship for employment visa status (e.g., H-1B visa status)?*',
      'Why are you interested in Northwind Robotics?*',
      'Which office would you prefer?',
    ])
    expect(form[0]).toMatchObject({ kind: 'file', required: 'required', accept: '.pdf,.doc,.docx' })
    // The form marks required fields with "*", so the unmarked ones aren't required.
    expect(form[2]).toMatchObject({ kind: 'file', required: 'optional' })
    expect(form[3]).toMatchObject({ label: 'LinkedIn Profile', required: 'optional' })
    expect(form[4]).toMatchObject({ required: 'optional' })
    expect(form[6]).toMatchObject({ kind: 'select', options: ['Yes', 'No'] })
    expect(form[7]).toMatchObject({ kind: 'textarea', required: 'required', hint: 'Maximum 250 words.' })
    expect(form[8]).toMatchObject({ kind: 'radio', options: ['Boston', 'Remote'] })
    // Nothing the applicant typed is ever captured.
    expect(JSON.stringify(form)).not.toMatch(/Ada|I love robots/)
  })

  it('reports nothing missing for a complete posting', () => {
    expect(job.missing).toEqual([])
  })
})

describe('Lever adapter', () => {
  it('captures every description section and categories', () => {
    const { job } = extract('lever-newgrad')
    expect(job.platform).toBe('lever')
    expect(job).toMatchObject({
      title: { value: 'Data Analyst, New Grad 2027' },
      company: { value: 'Harbor Analytics', evidence: [{ location: 'Lever page header logo' }] },
      location: { value: 'New York, NY' },
      employmentType: { value: 'Full-time' },
      workArrangement: { value: 'onsite' },
      jobId: { value: '8f3c2a10-5b7e-4d2a-9c1e-2f4b6d8a0c11' },
    })
    expect(job.salary.value).toMatchObject({ min: 85000, max: 95000, period: 'year' })
    expect(job.education.value?.fields).toEqual(['Statistics', 'Economics', 'Mathematics'])
    expect(job.graduation.value).toEqual({ earliest: null, latest: '2027-06' })
    expect(job.qualifications.find((q) => q.text.startsWith('1+ years'))?.kind).toBe('preferred')
    expect(job.experience.value).toEqual({ minYears: 1, kind: 'preferred' })
    expect(job.applicationForm).toBeNull()
  })
})

describe('Ashby adapter', () => {
  it('reads the left-pane details after client rendering', () => {
    const { job } = extract('ashby-research')
    expect(job).toMatchObject({
      platform: 'ashby',
      title: { value: 'Machine Learning Research Intern' },
      company: { value: 'Cobalt Aerospace' },
      location: { value: 'Remote (US)' },
      employmentType: { value: 'Internship' },
      workArrangement: { value: 'remote' },
      duration: { value: '10 weeks' },
      deadline: { value: '2026-12-01' },
    })
    expect(job.salary.value).toMatchObject({ min: 8000, max: 9000, period: 'month' })
    expect(job.education.value?.levels).toEqual(['master', 'doctorate'])
    expect(job.authorizationStatements[0]?.text).toMatch(/U\.S\. citizens or lawful permanent residents/)
    expect(job.qualifications.some((q) => /Applications are due/.test(q.text))).toBe(false)
    expect(job.missing).toEqual(['Start date'])
  })

  it('waits for client-rendered content before capturing', async () => {
    const { href } = loadFixture('ashby-research')
    expect(selectAdapter(new URL(href), document).isReady(document)).toBe(false)
    setTimeout(renderAshbyTemplate, 50)
    await expect(waitForJobContent(document, href, 2_000)).resolves.toBe(true)
  })

  it('times out cleanly when content never appears', async () => {
    const { href } = loadFixture('ashby-research')
    await expect(waitForJobContent(document, href, 100)).resolves.toBe(false)
  })
})

describe('generic fallback', () => {
  it('extracts what it can and reports what is missing', () => {
    const { job, snapshot } = extract('generic-careers')
    expect(job.platform).toBe('generic')
    expect(looksLikeJobPosting(snapshot)).toBe(true)
    expect(job.title.value).toBe('Product Design Intern')
    expect(job.company.value).toBe('Maple & Finch')
    expect(job.education.value).toMatchObject({ levels: ['bachelor'], currentlyEnrolled: true })
    // "Apply by March 1" has no year, so it cannot be treated as a confirmed date.
    expect(job.deadline).toMatchObject({ status: 'needs_verification', value: null })
    expect(job.missing).toEqual(
      expect.arrayContaining(['Location', 'Salary or pay range', 'Work arrangement (remote, hybrid, on-site)']),
    )
    // Navigation and footer text are not part of the description.
    expect(job.blocks.some((b) => /Home|©/.test(b.text))).toBe(false)
  })
})

describe('partial platforms', () => {
  it('Workday: reads automation-id fields and flags full-time interns', () => {
    const { job } = extract('workday-job')
    expect(job).toMatchObject({
      platform: 'workday',
      title: { value: 'Finance Intern (Summer 2027)' },
      location: { value: 'Hartford, CT' },
      jobId: { value: 'R-20391' },
      employmentType: { value: 'Internship, Full-time' },
      startDate: { value: 'Summer 2027' },
    })
    expect(job.missing).toContain('Company')
  })

  it('LinkedIn: reads the top card and description', () => {
    const { job } = extract('linkedin-job')
    expect(job).toMatchObject({
      platform: 'linkedin',
      title: { value: 'Backend Engineer' },
      company: { value: 'Quill Labs' },
      jobId: { value: '4012345678' },
      workArrangement: { value: 'remote' },
      experience: { value: { minYears: 2, kind: 'required' } },
    })
  })
})

describe('evidence traceability', () => {
  it.each(Object.keys(FIXTURE_URLS) as FixtureName[])('%s: every found field quotes text from the page', (name) => {
    const { job } = extract(name)
    const text = pageText()
    const fields = (Object.values(job) as unknown[]).filter(
      (value): value is Field<unknown> => !!value && typeof value === 'object' && 'status' in value,
    )
    for (const field of fields) {
      if (field.status === 'not_found') {
        expect(field.evidence).toEqual([])
        continue
      }
      expect(field.evidence.length).toBeGreaterThan(0)
      for (const evidence of field.evidence) {
        if (evidence.location.endsWith('URL')) continue
        // Structured data is quoted from the JSON-LD, which is in the page source.
        expect(text.includes(evidence.text) || document.documentElement.innerHTML.includes(evidence.text)).toBe(true)
      }
    }
  })
})
