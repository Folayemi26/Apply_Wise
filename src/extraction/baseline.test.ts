import { describe, expect, it } from 'vitest'
import { PageSnapshotSchema } from '@/domain/job'
import { FIXTURE_URLS, type FixtureName, loadFixture, renderAshbyTemplate } from '@/test/fixtures'
import { buildJobExtraction } from './analyze'
import { capturePage } from './capture'

// Locks what the original fixture postings produce, so changes to requirement detection can add
// to postings that were read badly without changing postings that were already read well.
describe('extraction baseline for the original fixtures', () => {
  it.each(Object.keys(FIXTURE_URLS) as FixtureName[])('%s', (name) => {
    const { href } = loadFixture(name)
    if (name === 'ashby-research') renderAshbyTemplate()
    const job = buildJobExtraction(PageSnapshotSchema.parse(capturePage(document, href, true)), '2026-12-19T00:00:00.000Z')
    expect({
      qualifications: job.qualifications.map((q) => ({ text: q.text, kind: q.kind, categories: q.categories, location: q.evidence.location })),
      responsibilities: job.responsibilities.map((r) => r.text),
      skills: job.skills.map((s) => `${s.name}:${s.kind}`).sort(),
      fields: Object.fromEntries(
        (['employmentType', 'workArrangement', 'startDate', 'duration', 'deadline', 'salary', 'education', 'graduation', 'gpa', 'experience'] as const).map(
          (key) => [key, job[key].value],
        ),
      ),
      authorization: job.authorizationStatements.map((a) => a.text),
      missing: job.missing,
    }).toMatchSnapshot()
  })
})
