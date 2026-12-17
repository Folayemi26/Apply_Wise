import { describe, expect, it } from 'vitest'
import type { Evidence, Field } from '@/domain/evidence'
import type { GraduationWindow, JobExtraction, SkillMention } from '@/domain/job'
import { emptyProfile, type Profile } from '@/domain/profile'
import type { ResumeSection, ResumeSummary } from '@/domain/resume'
import { buildJobExtraction } from '@/extraction/analyze'
import { capturePage } from '@/extraction/capture'
import { loadFixture } from '@/test/fixtures'
import { statesGpa, statesMonth, suggestImprovements } from './suggestions'

const posting = (text: string): Evidence => ({ text, source: 'job_description', location: 'Section "Requirements"' })
const skill = (name: string, kind: SkillMention['kind']): SkillMention => ({ name, kind, evidence: posting(`Experience with ${name}`) })

const missing = <T,>(): Field<T> => ({ value: null, status: 'not_found', evidence: [], method: null, extractedAt: '2026-01-01T00:00:00.000Z' })
const present = <T,>(value: T, text: string): Field<T> => ({ value, status: 'found', evidence: [posting(text)], method: 'rule', extractedAt: '2026-01-01T00:00:00.000Z' })

type Job = Parameters<typeof suggestImprovements>[0]
const job = (partial: Partial<Job> = {}): Job => ({ skills: [], gpa: missing(), graduation: missing(), qualifications: [], ...partial })
const skillsJob = (...skills: SkillMention[]) => job({ skills })

const section = (kind: ResumeSection['kind'], heading: string | null, text: string): ResumeSection => ({ kind, heading, text })
const version = (name: string, sections: ResumeSection[]) =>
  ({ id: `id-${name}`, name, uploadedAt: 1, text: sections.map((s) => s.text).join('\n'), sections }) as ResumeSummary

const profile = (partial: Partial<Profile> = {}): Profile => ({ ...emptyProfile, ...partial })

const kinds = (result: ReturnType<typeof suggestImprovements>) => result.suggestions.map((s) => `${s.kind}:${s.skill ?? ''}`)

describe('suggestImprovements: skills', () => {
  const main = version('Main', [section('skills', 'Skills', 'Python, SQL'), section('experience', 'Experience', 'Built a Python service.')])

  it('suggests nothing for a skill already shown in a main section', () => {
    const result = suggestImprovements(skillsJob(skill('Python', 'required')), [main], main.id, profile())
    expect(result.status).toBe('ready')
    expect(result.suggestions).toEqual([])
    expect(result.notShown).toEqual([])
  })

  it('quotes another version that mentions a skill this version lacks', () => {
    const other = version('Data roles', [section('contact', null, 'a@b.co'), section('skills', 'Skills', 'Python, Java, Tableau')])
    const result = suggestImprovements(skillsJob(skill('Java', 'required')), [main, other], main.id, profile())
    expect(result.suggestions).toEqual([
      {
        id: 'other_version:Java',
        kind: 'other_version',
        skill: 'Java',
        tier: 'required',
        text: 'Your "Data roles" version mentions Java. If that applies to this role, consider including it in this version too.',
        evidence: [posting('Experience with Java'), { text: 'Python, Java, Tableau', source: 'resume', location: 'Version "Data roles", Section "Skills"' }],
      },
    ])
  })

  it('points at the profile when no version shows the skill', () => {
    const result = suggestImprovements(skillsJob(skill('Docker', 'preferred')), [main], main.id, profile({ skills: ['Python', 'Docker'] }))
    expect(kinds(result)).toEqual(['profile:Docker'])
    expect(result.suggestions[0]!.tier).toBe('preferred')
    expect(result.suggestions[0]!.evidence[1]).toEqual({ text: 'Skills: Python, Docker', source: 'profile', location: 'Your profile' })
  })

  it('matches profile skills by their standard name, ignoring case', () => {
    const job = skillsJob(skill('PostgreSQL', 'required'), skill('JavaScript', 'required'))
    const result = suggestImprovements(job, [main], main.id, profile({ skills: ['postgres', 'JAVASCRIPT'] }))
    expect(kinds(result)).toEqual(['profile:PostgreSQL', 'profile:JavaScript'])
  })

  it('flags a skill seen only in contact details, and ignores contact details in other versions', () => {
    const here = version('Here', [section('contact', null, 'avery.dev/java | avery@example.com'), section('skills', 'Skills', 'Python')])
    const other = version('Other', [section('contact', null, 'avery.dev/java')])
    const result = suggestImprovements(skillsJob(skill('Java', 'required')), [here, other], here.id, profile())
    expect(kinds(result)).toEqual(['contact_only:Java'])
    expect(result.suggestions[0]!.text).toBe(
      'Java is detected only in your contact details, such as a link. If you use Java, consider naming it in your Skills or Experience section.',
    )
    expect(result.suggestions[0]!.evidence[1]).toEqual({ text: 'avery.dev/java | avery@example.com', source: 'resume', location: 'Top of resume' })

    const fromOther = suggestImprovements(skillsJob(skill('Java', 'required')), [main, other], main.id, profile())
    expect(fromOther.suggestions).toEqual([])
    expect(fromOther.notShown.map((s) => s.name)).toEqual(['Java'])
  })

  it('flags a skill seen only under an unrecognized heading', () => {
    const here = version('Here', [section('skills', 'Skills', 'Python'), section('other', 'Volunteering', 'Taught SQL to high school students.')])
    const result = suggestImprovements(skillsJob(skill('SQL', 'required')), [here], here.id, profile())
    expect(result.suggestions[0]!.text).toBe(
      `SQL appears only under "Volunteering". If it fits, consider also listing it in your Skills section so it's easy to find.`,
    )
  })

  it('gives each skill one suggestion, in priority order', () => {
    const here = version('Here', [section('other', 'Awards', 'Best SQL project award'), section('contact', null, 'avery.dev/java')])
    const other = version('Other', [section('skills', 'Skills', 'SQL, Java, Git')])
    const job = skillsJob(skill('SQL', 'required'), skill('Java', 'required'), skill('Git', 'required'))
    const result = suggestImprovements(job, [here, other], here.id, profile({ skills: ['SQL', 'Java', 'Git', 'Docker'] }))
    expect(kinds(result)).toEqual(['other_section:SQL', 'contact_only:Java', 'other_version:Git'])
  })

  it('prefers a main-section quote from another version over an unrecognized heading', () => {
    const other = version('Other', [section('other', 'Awards', 'Java hackathon winner'), section('experience', 'Experience', 'Wrote Java services.')])
    const result = suggestImprovements(skillsJob(skill('Java', 'required')), [main, other], main.id, profile())
    expect(result.suggestions[0]!.evidence[1]!.text).toBe('Wrote Java services.')
  })

  it('lists skills shown nowhere separately, never as suggestions', () => {
    const job = skillsJob(skill('Kubernetes', 'preferred'), skill('C++', 'required'), skill('Python', 'required'))
    const result = suggestImprovements(job, [main], main.id, profile({ skills: ['Kubernetes'] }))
    expect(kinds(result)).toEqual(['profile:Kubernetes'])
    expect(result.notShown).toEqual([{ name: 'C++', tier: 'required', evidence: posting('Experience with C++') }])
    const suggested = new Set(result.suggestions.map((s) => s.skill))
    expect(result.notShown.some((s) => suggested.has(s.name))).toBe(false)
  })

  it('ignores skills the posting only mentions, and counts a skill in both tiers once, as required', () => {
    const job = skillsJob(skill('Docker', 'mentioned'), skill('Java', 'preferred'), skill('Java', 'required'))
    const result = suggestImprovements(job, [main], main.id, profile({ skills: ['Docker', 'Java'] }))
    expect(kinds(result)).toEqual(['profile:Java'])
    expect(result.suggestions[0]!.tier).toBe('required')
  })

  it('never uses another version with no text', () => {
    const empty = version('Scan', [])
    const result = suggestImprovements(skillsJob(skill('Java', 'required')), [main, empty], main.id, profile())
    expect(result.notShown.map((s) => s.name)).toEqual(['Java'])
  })
})

describe('suggestImprovements: status', () => {
  it('reports a version with no text', () => {
    const scan = version('Scan', [])
    expect(suggestImprovements(skillsJob(skill('Java', 'required')), [scan], scan.id, profile()).status).toBe('no_text')
  })

  it('reports nothing to compare when the posting has no skills, GPA, or window', () => {
    const v = version('V', [section('skills', 'Skills', 'Python')])
    expect(suggestImprovements(skillsJob(skill('Java', 'mentioned')), [v], v.id, profile()).status).toBe('nothing_to_compare')
  })

  it('notes when the profile is empty', () => {
    const v = version('V', [section('skills', 'Skills', 'Python')])
    expect(suggestImprovements(skillsJob(skill('Java', 'required')), [v], v.id, profile()).profileUnused).toBe(true)
    expect(suggestImprovements(skillsJob(skill('Java', 'required')), [v], v.id, profile({ graduation: '2028-05' })).profileUnused).toBe(false)
  })
})

describe('suggestImprovements: GPA and graduation', () => {
  const gpaJob = job({ gpa: present({ minimum: 3, scale: 4, kind: 'required' as const }, 'Minimum GPA of 3.0/4.0') })
  const noGpa = version('No GPA', [section('education', 'Education', 'State University, B.S., expected May 2028')])
  const withGpa = version('With GPA', [section('education', 'Education', 'State University, GPA 3.6 / 4.0')])

  it('suggests stating a GPA that meets the minimum', () => {
    const result = suggestImprovements(gpaJob, [noGpa], noGpa.id, profile({ gpa: { value: 3.6, scale: 4 } }))
    expect(result.suggestions).toEqual([
      {
        id: 'gpa',
        kind: 'gpa',
        skill: null,
        tier: 'required',
        text: "The posting asks for a minimum GPA of 3.0 / 4.0. Your profile GPA (3.6 / 4) meets it, and this version doesn't state a GPA. Consider adding it to Education.",
        evidence: [posting('Minimum GPA of 3.0/4.0'), { text: 'GPA: 3.6 / 4', source: 'profile', location: 'Your profile' }],
      },
    ])
  })

  it('converts the GPA to the posting scale', () => {
    const above = suggestImprovements(gpaJob, [noGpa], noGpa.id, profile({ gpa: { value: 4.5, scale: 5 } }))
    expect(above.suggestions[0]!.text).toContain("(4.5 / 5, 3.60 on the posting's scale)")
    expect(suggestImprovements(gpaJob, [noGpa], noGpa.id, profile({ gpa: { value: 3.5, scale: 5 } })).suggestions).toEqual([])
  })

  it('stays quiet below the minimum, without a profile GPA, or when the version states one', () => {
    expect(suggestImprovements(gpaJob, [noGpa], noGpa.id, profile({ gpa: { value: 2.9, scale: 4 } })).suggestions).toEqual([])
    expect(suggestImprovements(gpaJob, [noGpa], noGpa.id, profile()).suggestions).toEqual([])
    expect(suggestImprovements(gpaJob, [withGpa], withGpa.id, profile({ gpa: { value: 3.6, scale: 4 } })).suggestions).toEqual([])
  })

  const window = (earliest: string | null, latest: string | null) =>
    job({ graduation: present<GraduationWindow>({ earliest, latest }, 'Graduating between December 2027 and June 2028') })

  it('suggests stating a graduation month inside the window', () => {
    const v = version('V', [section('education', 'Education', 'State University, B.S. Computer Science')])
    const result = suggestImprovements(window('2027-12', '2028-06'), [v], v.id, profile({ graduation: '2028-05' }))
    expect(kinds(result)).toEqual(['graduation:'])
    expect(result.suggestions[0]!.text).toMatch(/window is Dec 2027 – Jun 2028\. Your profile's graduation date \(May 2028\) is inside it/)
  })

  it('stays quiet outside the window, without a profile date, or when the version states the month', () => {
    const v = version('V', [section('education', 'Education', 'State University')])
    expect(suggestImprovements(window('2027-12', '2028-06'), [v], v.id, profile({ graduation: '2028-08' })).suggestions).toEqual([])
    expect(suggestImprovements(window('2027-12', '2028-06'), [v], v.id, profile({ graduation: '2027-05' })).suggestions).toEqual([])
    expect(suggestImprovements(window(null, '2028-06'), [v], v.id, profile()).suggestions).toEqual([])
    expect(suggestImprovements(window('2027-12', '2028-06'), [noGpa], noGpa.id, profile({ graduation: '2028-05' })).suggestions).toEqual([])
  })
})

describe('statesMonth and statesGpa', () => {
  it.each(['May 2028', 'may 2028', 'May. 2028', 'May, 2028', '05/2028', '5/2028', '05-2028', '2028-05', '2028/05', 'Expected: May 2028'])(
    'finds May 2028 in "%s"',
    (text) => expect(statesMonth(text, '2028-05')).toBe(true),
  )

  it.each(['June 2028', 'May 2027', '15/2028', '2028-051', 'Mayfield 2028', '2028', '105/2028'])('does not find May 2028 in "%s"', (text) =>
    expect(statesMonth(text, '2028-05')).toBe(false),
  )

  it('knows Sept and full month names', () => {
    expect(statesMonth('Sept 2027', '2027-09')).toBe(true)
    expect(statesMonth('September 2027', '2027-09')).toBe(true)
    expect(statesMonth('December 2027', '2027-12')).toBe(true)
  })

  it('finds a GPA however it is written', () => {
    for (const text of ['GPA 3.6', 'Cumulative GPA: 3.6', 'CGPA 8.1/10', 'Grade point average 3.6']) expect(statesGpa(text)).toBe(true)
    expect(statesGpa('Graduated with honors')).toBe(false)
  })
})

describe('suggestImprovements: Greenhouse fixture', () => {
  it('uses the posting GPA and graduation window extracted from the page', () => {
    const { href } = loadFixture('greenhouse-intern')
    const extracted: JobExtraction = buildJobExtraction(capturePage(document, href, true))
    const v = version('Data', [section('education', 'Education', 'State University, B.S. Computer Science'), section('skills', 'Skills', 'Python, Git')])
    const result = suggestImprovements(extracted, [v], v.id, profile({ gpa: { value: 3.6, scale: 4 }, graduation: '2028-05', skills: ['Docker'] }))
    expect(kinds(result)).toEqual(['profile:Docker', 'gpa:', 'graduation:'])
    expect(result.notShown.map((s) => s.name)).toEqual(['Java', 'C++', 'Linux', 'Kubernetes', 'Distributed Systems'])
  })
})
