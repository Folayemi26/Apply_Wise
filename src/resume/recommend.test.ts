import { describe, expect, it } from 'vitest'
import type { SkillMention } from '@/domain/job'
import type { ResumeSection, ResumeSummary } from '@/domain/resume'
import { type Recommendation, recommendResume } from './recommend'

const skill = (name: string, kind: SkillMention['kind']): SkillMention => ({
  name,
  kind,
  evidence: { text: `Experience with ${name}`, source: 'job_description', location: 'Section "Requirements"' },
})

const job = {
  skills: [skill('Python', 'required'), skill('Java', 'required'), skill('Git', 'required'), skill('Docker', 'preferred'), skill('Kubernetes', 'preferred')],
}

let nextAt = 1
const version = (name: string, skills: string, uploadedAt = nextAt++, sections?: ResumeSection[]) =>
  ({
    id: `id-${name}`,
    name,
    uploadedAt,
    text: skills,
    sections: sections ?? [{ kind: 'skills', heading: 'Skills', text: skills }],
  }) as ResumeSummary

const ranking = (result: Recommendation) => result.rows.map((row) => row.name)

describe('recommendResume', () => {
  it('ranks required skills above preferred ones', () => {
    const preferredHeavy = version('Cloud', 'Python, Docker, Kubernetes', 30)
    const requiredHeavy = version('Backend', 'Python, Java', 10)
    const result = recommendResume(job, [preferredHeavy, requiredHeavy])
    expect(result.status).toBe('recommended')
    expect(result.recommendedId).toBe('id-Backend')
    expect(result.rows.map((row) => [row.name, row.required, row.preferred])).toEqual([
      ['Backend', { found: 2, total: 3 }, { found: 0, total: 2 }],
      ['Cloud', { found: 1, total: 3 }, { found: 2, total: 2 }],
    ])
    expect(result.reasons[0]).toBe('2 of 3 required skills detected, more than any other version (next best: 1 of 3).')
    expect(result.tieBreak).toBeNull()
  })

  it('uses preferred skills when required counts tie', () => {
    const result = recommendResume(job, [version('Plain', 'Python, Java', 50), version('DevOps', 'Python, Java, Docker', 5)])
    expect(result.recommendedId).toBe('id-DevOps')
    expect(result.reasons).toEqual([
      '2 of 3 required skills detected, the same as the next best version.',
      '1 of 2 preferred skills detected, more than any other version (next best: 0 of 2).',
      'Docker was detected only in this version.',
    ])
  })

  it('defaults to the newest upload on a full tie, without calling it better', () => {
    const older = version('Data roles', 'Python, Git', 100)
    const newer = version('General', 'Python, Java', 200)
    const weaker = version('Weak', 'Python', 1)
    const result = recommendResume(job, [older, weaker, newer])
    expect(result.recommendedId).toBe('id-General')
    expect(result.tieBreak).toBe('newest')
    expect(result.tiedWith).toEqual(['Data roles'])
    expect(result.reasons).toEqual([
      '2 of 3 required skills and 0 of 2 preferred skills detected.',
      'Tied with “Data roles” on required and preferred skill coverage. The newest upload is shown as the default; this doesn\'t mean it\'s a better resume.',
    ])
    expect(result.distinguishing).toEqual([])
    expect(ranking(result)).toEqual(['General', 'Data roles', 'Weak'])
  })

  it('breaks a tie with equal upload times by id, whatever the input order', () => {
    const b = { ...version('B', 'Java', 500), id: 'id-b' }
    const a = { ...version('A', 'Git', 500), id: 'id-a' }
    for (const input of [
      [a, b],
      [b, a],
    ]) {
      const result = recommendResume(job, input)
      expect(result.recommendedId).toBe('id-a')
      expect(result.tieBreak).toBe('fixed_order')
      expect(result.reasons[1]).toBe(
        'Tied with “B” on required and preferred skill coverage, and uploaded at the same time. One is shown as the default by a fixed order; this doesn\'t mean it\'s a better resume.',
      )
    }
  })

  it('reports counts without a comparison for a single version', () => {
    const result = recommendResume(job, [version('Only', 'Python, Docker')])
    expect(result.status).toBe('single')
    expect(result.recommendedId).toBe('id-Only')
    expect(result.reasons).toEqual(['This is your only version. ApplyWise detected 1 of 3 required skills and 1 of 2 preferred skills in it.'])
  })

  it('makes no pick when the posting names no required or preferred skills, or there are no versions', () => {
    const resumes = [version('A', 'Python'), version('B', 'Java')]
    expect(recommendResume({ skills: [] }, resumes)).toMatchObject({ status: 'no_skills', recommendedId: null, reasons: [] })
    expect(recommendResume({ skills: [skill('Python', 'mentioned')] }, resumes)).toMatchObject({ status: 'no_skills', recommendedId: null })
    expect(recommendResume(job, [])).toMatchObject({ status: 'no_skills', recommendedId: null, rows: [] })
  })

  it('names the skills detected only in the pick, with posting and resume excerpts', () => {
    const result = recommendResume(job, [version('Full', 'Python, Java, Git, Kubernetes', 1), version('Part', 'Python, Docker', 2)])
    expect(result.recommendedId).toBe('id-Full')
    expect(result.reasons).toEqual([
      '3 of 3 required skills detected, more than any other version (next best: 1 of 3).',
      '1 of 2 preferred skills detected.',
      'Java, Git, and Kubernetes were detected only in this version.',
    ])
    expect(result.distinguishing.map((s) => s.name)).toEqual(['Java', 'Git', 'Kubernetes'])
    expect(result.distinguishing[0]).toEqual({
      name: 'Java',
      tier: 'required',
      postingEvidence: { text: 'Experience with Java', source: 'job_description', location: 'Section "Requirements"' },
      resumeEvidence: { text: 'Python, Java, Git, Kubernetes', source: 'resume', location: 'Section "Skills"' },
    })
  })

  it('never says a skill is missing or lacking', () => {
    const results = [
      recommendResume(job, [version('X', 'Python', 1), version('Y', '', 2)]),
      recommendResume(job, [version('X', 'Python', 1), version('Y', 'Java', 1)]),
      recommendResume(job, [version('X', 'Python, Docker', 1), version('Y', 'Kubernetes', 2)]),
    ]
    for (const reason of results.flatMap((r) => r.reasons)) expect(reason).not.toMatch(/missing|lack|doesn't have|not found/i)
  })

  it('lists versions with no text but never ranks them', () => {
    const empty = version('Blank', '   ', 900, [])
    const result = recommendResume(job, [empty, version('Readable', 'Python', 1)])
    expect(result.status).toBe('single')
    expect(result.recommendedId).toBe('id-Readable')
    expect(result.reasons[0]).toMatch(/^This is the only version ApplyWise could read\./)
    expect(result.rows.map((row) => [row.name, row.ranked, row.readIssue])).toEqual([
      ['Readable', true, null],
      ['Blank', false, 'no_text'],
    ])
    expect(recommendResume(job, [empty])).toMatchObject({ status: 'no_text', recommendedId: null })
  })

  it('flags versions with no detected headings but still ranks them on their whole text', () => {
    const noHeadings = version('Plain text', 'I use Python, Java and Git daily.', 1, [
      { kind: 'other', heading: null, text: 'I use Python, Java and Git daily.' },
    ])
    const result = recommendResume(job, [noHeadings, version('Short', 'Python', 2)])
    expect(result.recommendedId).toBe('id-Plain text')
    expect(result.rows[0]).toMatchObject({ readIssue: 'no_sections', ranked: true, required: { found: 3, total: 3 } })
  })
})
