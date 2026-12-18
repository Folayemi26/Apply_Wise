import { describe, expect, it } from 'vitest'
import type { JobExtraction } from '@/domain/job'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { FIXTURE_URLS, GREENHOUSE_REVISIONS, loadHtml, readFixture, revise } from '@/test/fixtures'
import { describeChanges, pageVersion } from './job-changes'

function analyze(html: string): JobExtraction {
  const { href } = loadHtml(html, FIXTURE_URLS['greenhouse-intern'])
  return buildJobExtraction(capturePage(document, href, true))
}

const original = analyze(readFixture('greenhouse-intern'))
const revised = analyze(revise(readFixture('greenhouse-intern'), GREENHOUSE_REVISIONS))

describe('describing what changed', () => {
  it('finds nothing when the page is the same, even if scanned again later', () => {
    const again = { ...analyze(readFixture('greenhouse-intern')), id: 'other', extractedAt: '2030-01-01T00:00:00.000Z' }
    expect(describeChanges(original, again)).toEqual([])
    expect(pageVersion(again)).toBe(pageVersion(original))
  })

  it('names each change in plain terms with quotes from both versions', () => {
    const changes = describeChanges(original, revised)
    const byId = Object.fromEntries(changes.map((change) => [change.id, change]))

    expect(byId['field-Deadline']).toEqual({
      id: 'field-Deadline',
      title: 'Deadline changed',
      detail: 'Jan 31, 2027 → Feb 14, 2027',
      before: ['Applications close on January 31, 2027.'],
      after: ['Applications close on February 14, 2027.'],
    })
    expect(byId.sponsorship).toEqual({
      id: 'sponsorship',
      title: 'Sponsorship changed',
      detail: 'Sponsorship explicitly unavailable → Sponsorship explicitly available',
      before: [
        'Northwind Robotics is unable to sponsor or take over sponsorship of an employment visa (for example, H-1B) now or in the future.',
      ],
      after: ['Northwind Robotics will sponsor an employment visa (for example, H-1B) for this role.'],
    })
    expect(byId.requirements).toEqual({
      id: 'requirements',
      title: 'Requirements: 1 requirement added, 1 requirement removed',
      before: ['Coursework in distributed systems or robotics'],
      after: ['Experience with SQL databases'],
    })
    // Deadline first: fields lead, then sponsorship, requirements, checklist, description.
    expect(changes[0]!.id).toBe('field-Deadline')
    expect(changes.map((c) => c.id).indexOf('sponsorship')).toBeLessThan(changes.map((c) => c.id).indexOf('requirements'))
    expect(pageVersion(revised)).not.toBe(pageVersion(original))
  })

  it("doesn't repeat a field, requirement, or sponsorship sentence as a description change", () => {
    const ids = describeChanges(original, revised).map((change) => change.id)
    expect(ids).toEqual(['field-Deadline', 'sponsorship', 'requirements'])
  })

  it('reports fields that appear or disappear, and description-only edits', () => {
    const noLocation: JobExtraction = { ...original, location: { ...original.location, value: null } }
    expect(describeChanges(original, noLocation)).toEqual([
      { id: 'field-Location', title: 'Location removed', detail: 'Boston, MA (Hybrid) → Not stated', before: [], after: [] },
    ])
    expect(describeChanges(noLocation, original)[0]).toMatchObject({ title: 'Location added', detail: 'Not stated → Boston, MA (Hybrid)' })

    const extra: JobExtraction = { ...original, blocks: [...original.blocks, { text: 'We offer free lunch on Fridays.', kind: 'paragraph', section: null }] }
    expect(describeChanges(original, extra)).toEqual([
      { id: 'description', title: 'Description: 1 paragraph added', before: [], after: ['We offer free lunch on Fridays.'] },
    ])
    expect(describeChanges(extra, original)[0]!.title).toBe('Description: 1 paragraph removed')
  })

  it('ignores spacing differences', () => {
    const spaced: JobExtraction = { ...original, location: { ...original.location, value: '  Boston,  MA (Hybrid) ' } }
    expect(describeChanges(original, spaced)).toEqual([])
  })
})
