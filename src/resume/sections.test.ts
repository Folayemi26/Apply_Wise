import { describe, expect, it } from 'vitest'
import { detectSections, headingKind } from './sections'

const kinds = (text: string) => detectSections(text).map((s) => [s.kind, s.heading])

describe('headingKind', () => {
  it.each([
    ['Experience', 'experience'],
    ['WORK EXPERIENCE', 'experience'],
    ['Professional Experience:', 'experience'],
    ['Employment History', 'experience'],
    ['Technical Skills', 'skills'],
    ['Skills & Abilities', 'skills'],
    ['EDUCATION', 'education'],
    ['Personal Projects', 'projects'],
    ['Summary', 'summary'],
    ['Contact Information', 'contact'],
    ['Awards', 'other'],
    ['Leadership Experience', 'other'],
    ['Research', 'other'],
  ])('%s → %s', (line, kind) => {
    expect(headingKind(line)).toBe(kind)
  })

  it.each([
    'Five years of experience building APIs.',
    'Experience with Python and SQL',
    'Skills: Python, Java',
    'Software Engineering Intern',
    'Relevant experience in distributed systems and cloud infrastructure',
    '',
  ])('is not a heading: %s', (line) => {
    expect(headingKind(line)).toBeNull()
  })

  it('treats unknown capitalized lines as headings only when headings are in capitals', () => {
    expect(headingKind('RESEARCH POSTERS')).toBeNull()
    expect(headingKind('RESEARCH POSTERS', true)).toBe('other')
    expect(headingKind('Research Posters', true)).toBeNull()
  })
})

describe('detectSections', () => {
  it('splits a typical resume and keeps contact details at the top', () => {
    const text = [
      'Avery Chen',
      'avery@example.com | (555) 010-2030',
      'Education',
      'State University, B.S. Computer Science',
      'Experience',
      'Intern, Northwind Labs',
      'Technical Skills',
      'Python, Java',
      'Awards',
      "Dean's List",
    ].join('\n')
    const sections = detectSections(text)
    expect(sections.map((s) => s.kind)).toEqual(['contact', 'education', 'experience', 'skills', 'other'])
    expect(sections[0]).toEqual({ kind: 'contact', heading: null, text: 'Avery Chen\navery@example.com | (555) 010-2030' })
    expect(sections[2]).toEqual({ kind: 'experience', heading: 'Experience', text: 'Intern, Northwind Labs' })
    expect(sections[4]?.heading).toBe('Awards')
  })

  it('does not start a section on a sentence that mentions a section name', () => {
    const text = ['Experience', 'Built tools.', 'Skills used: Python and SQL.', 'Experience with on-call rotations.'].join('\n')
    expect(kinds(text)).toEqual([['experience', 'Experience']])
  })

  it('classifies text with no recognized headings as other', () => {
    expect(kinds('I build tools for my library.\nMostly in Python.')).toEqual([['other', null]])
  })

  it('classifies an introduction without contact details as other', () => {
    expect(kinds('Avery Chen\nAspiring engineer\nEducation\nState University')).toEqual([
      ['other', null],
      ['education', 'Education'],
    ])
  })

  it('keeps only the lines up to the last contact detail as contact', () => {
    const sections = detectSections('Avery Chen\navery@example.com\nI love building things.\nSkills\nPython')
    expect(sections.map((s) => [s.kind, s.text])).toEqual([
      ['contact', 'Avery Chen\navery@example.com'],
      ['other', 'I love building things.'],
      ['skills', 'Python'],
    ])
  })

  it('does not mistake a capitalized name for a heading', () => {
    const sections = detectSections('AVERY CHEN\navery@example.com\nSKILLS\nPython\nRESEARCH POSTERS\nBus delays')
    expect(sections.map((s) => [s.kind, s.heading])).toEqual([
      ['contact', null],
      ['skills', 'SKILLS'],
      ['other', 'RESEARCH POSTERS'],
    ])
  })

  it('keeps a heading with nothing under it', () => {
    expect(detectSections('Projects\nSkills\nPython')).toEqual([
      { kind: 'projects', heading: 'Projects', text: '' },
      { kind: 'skills', heading: 'Skills', text: 'Python' },
    ])
  })

  it('returns nothing for empty text', () => {
    expect(detectSections('')).toEqual([])
  })
})
