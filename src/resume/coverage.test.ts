import { describe, expect, it } from 'vitest'
import type { Evidence } from '@/domain/evidence'
import type { SkillMention } from '@/domain/job'
import type { ResumeSection } from '@/domain/resume'
import { findSkillMatches } from '@/extraction/skills'
import { assessCoverage, tierTotal } from './coverage'
import { mergeSkills, skillsToOffer } from './profile-skills'

const posting = (text: string): Evidence => ({ text, source: 'job_description', location: 'Section "Requirements"' })
const skill = (name: string, kind: SkillMention['kind'], text = `Experience with ${name}`): SkillMention => ({ name, kind, evidence: posting(text) })

const sections: ResumeSection[] = [
  { kind: 'contact', heading: null, text: 'Avery Chen\navery@example.com | github.com/avery' },
  { kind: 'experience', heading: 'Work Experience', text: 'Intern, Northwind\nBuilt a JS dashboard and Python ETL jobs.' },
  { kind: 'skills', heading: 'Technical Skills', text: 'Python, SQL, Git\nC-suite reporting' },
]
const resume = { sections }

describe('findSkillMatches', () => {
  it('finds every mention in reading order, including aliases', () => {
    expect(findSkillMatches('Python and JS; later python again').map((m) => [m.name, m.match, m.index])).toEqual([
      ['Python', 'Python', 0],
      ['JavaScript', 'JS', 11],
      ['Python', 'python', 21],
    ])
  })

  it('keeps the dictionary boundaries for short names', () => {
    expect(findSkillMatches('C-suite, R&D, and C++').map((m) => m.name)).toEqual(['C++'])
  })
})

describe('assessCoverage', () => {
  const job = {
    skills: [
      skill('Python', 'required', 'Experience with Python or Java'),
      skill('Java', 'required', 'Experience with Python or Java'),
      skill('JavaScript', 'preferred'),
      skill('Docker', 'preferred'),
      skill('Git', 'mentioned', 'We use Git daily'),
    ],
  }

  it('splits required and preferred skills into found and missing, with quotes from both sides', () => {
    const result = assessCoverage(job, resume)
    expect(result.tiers.required.found.map((s) => s.name)).toEqual(['Python'])
    expect(result.tiers.required.missing.map((s) => s.name)).toEqual(['Java'])
    expect(result.tiers.preferred.found.map((s) => s.name)).toEqual(['JavaScript'])
    expect(result.tiers.preferred.missing.map((s) => s.name)).toEqual(['Docker'])

    const python = result.tiers.required.found[0]
    expect(python?.postingEvidence.text).toBe('Experience with Python or Java')
    expect(python?.resumeEvidence).toEqual([
      { text: 'Built a JS dashboard and Python ETL jobs.', source: 'resume', location: 'Section "Work Experience"' },
      { text: 'Python, SQL, Git', source: 'resume', location: 'Section "Technical Skills"' },
    ])
    expect(result.tiers.required.missing[0]?.resumeEvidence).toEqual([])
  })

  it('matches aliases through the shared dictionary', () => {
    const javascript = assessCoverage(job, resume).tiers.preferred.found[0]
    expect(javascript?.resumeEvidence[0]?.text).toBe('Built a JS dashboard and Python ETL jobs.')
  })

  it('lists mentioned skills without counting them', () => {
    const result = assessCoverage(job, resume)
    expect(result.mentioned.map((s) => [s.name, s.found])).toEqual([['Git', true]])
    expect(tierTotal(result.tiers.required) + tierTotal(result.tiers.preferred)).toBe(4)
  })

  it('ranks contact details last and quotes at most two lines', () => {
    const many: ResumeSection[] = [
      { kind: 'contact', heading: null, text: 'github.com/avery · Git enthusiast' },
      { kind: 'experience', heading: 'Experience', text: 'Git at work' },
      { kind: 'projects', heading: 'Projects', text: 'Git in projects' },
    ]
    const found = assessCoverage({ skills: [skill('Git', 'required')] }, { sections: many }).tiers.required.found[0]
    expect(found?.resumeEvidence.map((e) => e.location)).toEqual(['Section "Experience"', 'Section "Projects"'])
  })

  it('labels the top of the resume when a skill is only there', () => {
    const only: ResumeSection[] = [{ kind: 'contact', heading: null, text: 'Avery · Python developer · avery@example.com' }]
    const found = assessCoverage({ skills: [skill('Python', 'required')] }, { sections: only }).tiers.required.found[0]
    expect(found?.resumeEvidence[0]?.location).toBe('Top of resume')
  })

  it('does not count "C" in "C-suite"', () => {
    const result = assessCoverage({ skills: [skill('C', 'required')] }, resume)
    expect(result.tiers.required.missing.map((s) => s.name)).toEqual(['C'])
  })

  it('says so when the posting names no recognized skills', () => {
    const result = assessCoverage({ skills: [] }, resume)
    expect(result.hasPostingSkills).toBe(false)
    expect(tierTotal(result.tiers.required)).toBe(0)
  })
})

describe('skillsToOffer', () => {
  it('offers resume skills missing from the profile, ignoring case and contact details', () => {
    expect(skillsToOffer(resume, { skills: ['python'] })).toEqual(['JavaScript', 'SQL', 'Git', 'ETL'])
  })

  it('offers nothing when the profile already has them all', () => {
    expect(skillsToOffer(resume, { skills: ['Python', 'JavaScript', 'SQL', 'ETL', 'Git'] })).toEqual([])
  })
})

describe('mergeSkills', () => {
  it('keeps existing skills and their order, and skips repeats', () => {
    expect(mergeSkills(['Python', 'Linux'], ['python', 'SQL', ' SQL ', ''])).toEqual(['Python', 'Linux', 'SQL'])
  })
})
