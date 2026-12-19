import { describe, expect, it } from 'vitest'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { assessCoverage } from './coverage'
import { recommendResume } from './recommend'
import { unrecognizedRequirements } from './requirements'

/** Extracts a synthetic company careers page through the same rules real pages use. */
function posting(title: string, required: string[], preferred: string[]): JobExtraction {
  const items = (lines: string[]) => lines.map((line) => `<li>${line}</li>`).join('')
  const html = `<!doctype html><html lang="en"><head><title>${title} | Careers at Example Co</title>
    <meta property="og:site_name" content="Example Co"></head><body><main><article class="career-post">
    <h1>${title}</h1><p class="meta">New York, NY · Full-time</p><section class="job-description">
    <h2>About the role</h2><p>You will join a small, collaborative team and support day-to-day work across several
    projects. We value curiosity, care for detail, and clear thinking, and we offer mentorship, a structured
    onboarding program, and regular feedback from experienced colleagues throughout your first year with us.</p>
    <h2>Responsibilities</h2><ul><li>Support the team on day-to-day work</li></ul>
    <h2>Qualifications</h2><ul>${items(required)}</ul>
    <h2>Preferred qualifications</h2><ul>${items(preferred)}</ul></section></article></main></body></html>`
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  document.replaceChild(document.importNode(parsed.documentElement, true), document.documentElement)
  return buildJobExtraction(capturePage(document, `https://careers.example-company.test/jobs/${encodeURIComponent(title)}`, true))
}

const resume = (id: string, text: string, uploadedAt: number) =>
  ({ id, name: id, uploadedAt, text, sections: [{ kind: 'experience', heading: 'Experience', text }] }) as ResumeSummary

const named = (job: JobExtraction, kind: 'required' | 'preferred') => job.skills.filter((s) => s.kind === kind).map((s) => s.name)

describe('skills across industries, with no industry chosen', () => {
  it('reads a finance posting and flags what it can’t recognize', () => {
    const job = posting(
      'Investment Banking Analyst',
      ['Build DCF and LBO models in Excel', 'Strong written communication skills', 'Comfort working long hours in a deal team'],
      ['Experience with Bloomberg or Capital IQ', 'Series 79 license'],
    )
    expect(named(job, 'required')).toEqual(['Excel', 'DCF', 'LBO', 'Written Communication'])
    expect(named(job, 'preferred')).toEqual(['Bloomberg Terminal', 'Capital IQ'])
    expect(unrecognizedRequirements(job).map((r) => [r.kind, r.evidence.text])).toEqual([
      ['required', 'Comfort working long hours in a deal team'],
      ['preferred', 'Series 79 license'],
    ])

    const banking = resume('banking', 'Built discounted cash flow and LBO models in Excel; pulled comps from Capital IQ.', 1)
    const general = resume('general', 'Wrote client memos; strong written communication.', 2)
    const coverage = assessCoverage(job, banking)
    expect(coverage.tiers.required.found.map((s) => s.name)).toEqual(['Excel', 'DCF', 'LBO'])

    const result = recommendResume(job, [general, banking])
    expect(result.recommendedId).toBe('banking')
    expect(result.reasons.at(-1)).toBe("2 requirements weren't recognized as skills and aren't counted; review them under Not counted in the skills card.")
    expect(result.unrecognizedCount).toBe(2)
  })

  it('reads a healthcare posting with the same profile-free engine', () => {
    const job = posting(
      'Clinical Research Coordinator',
      ['Current BLS certification', 'Working knowledge of HIPAA', 'Experience with Epic EHR'],
      ['Phlebotomy experience', 'Bilingual in Spanish'],
    )
    expect(named(job, 'required')).toEqual(['BLS', 'HIPAA', 'EHR'])
    expect(named(job, 'preferred')).toEqual(['Phlebotomy'])
    expect(unrecognizedRequirements(job).map((r) => r.evidence.text)).toEqual(['Bilingual in Spanish'])

    const result = recommendResume(job, [resume('clinic', 'CPR and BLS certified. Charted in Cerner under HIPAA rules.', 1)])
    expect(result.status).toBe('single')
    expect(result.reasons).toEqual([
      'This is your only version. ApplyWise detected 3 of 3 required skills and 0 of 1 preferred skill in it.',
      "1 requirement wasn't recognized as a skill and isn't counted; review it under Not counted in the skills card.",
    ])
  })

  it('doesn’t flag requirements other rules already check', () => {
    const job = posting(
      'Supply Chain Analyst',
      ["Bachelor's degree in Supply Chain or Business", 'Experience with inventory management in an ERP', 'Must be authorized to work in the U.S.'],
      [],
    )
    expect(named(job, 'required')).toEqual(['Inventory Management', 'ERP'])
    expect(unrecognizedRequirements(job)).toEqual([])
  })
})
