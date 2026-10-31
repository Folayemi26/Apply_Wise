import { describe, expect, it } from 'vitest'
import { parseDate, parseMonthYear } from './dates'
import { arrangementOf, normalizeEmploymentType, parseSalary } from './fields'
import { classifySection } from './sections'
import { findSkills } from './skills'

describe('dates', () => {
  it.each([
    ['January 31, 2027', '2027-01-31'],
    ['Jan 31st 2027', '2027-01-31'],
    ['31 January 2027', '2027-01-31'],
    ['2027-01-31', '2027-01-31'],
    ['1/31/2027', '2027-01-31'],
    ['February 30, 2027', null],
    ['March 1', null],
  ])('parseDate(%s) = %s', (text, expected) => {
    expect(parseDate(text)).toBe(expected)
  })

  it.each([
    ['May 2027', { start: '2027-05', end: '2027-05' }],
    ['Spring 2027', { start: '2027-01', end: '2027-05' }],
    ['fall of 2026', { start: '2026-09', end: '2026-12' }],
    ['2028', { start: '2028-01', end: '2028-12' }],
    ['06/2027', { start: '2027-06', end: '2027-06' }],
    ['Someday 2027', null],
  ])('parseMonthYear(%s)', (text, expected) => {
    expect(parseMonthYear(text)).toEqual(expected)
  })
})

describe('salary', () => {
  it.each([
    ['$45 - $52 per hour', { min: 45, max: 52, period: 'hour' }],
    ['The salary range is $120,000 to $150,000.', { min: 120000, max: 150000, period: 'year' }],
    ['$95k–$110k base', { min: 95000, max: 110000, period: null }],
    ['Stipend: $6,500/month', { min: 6500, max: null, period: 'month' }],
  ])('%s', (text, expected) => {
    expect(parseSalary(text)).toMatchObject(expected)
  })
})

describe('skills dictionary', () => {
  it('finds technologies with their aliases', () => {
    expect(findSkills('Experience with React.js, Node.js, Postgres, and GCP')).toEqual(
      expect.arrayContaining(['React', 'Node.js', 'PostgreSQL', 'Google Cloud']),
    )
    expect(findSkills('C/C++, C#, and R')).toEqual(expect.arrayContaining(['C', 'C++', 'C#', 'R']))
  })

  it.each([
    'Spring 2027 internship in our New York office',
    'The rest of the team will help you excel in this role',
    'Join networking events with C-suite leaders and our R&D group',
    'Go above and beyond for customers',
    'JavaScript only',
  ])('avoids false positives: %s', (text) => {
    const found = findSkills(text)
    expect(found).not.toContain('Spring Boot')
    expect(found).not.toContain('REST APIs')
    expect(found).not.toContain('Excel')
    expect(found).not.toContain('C')
    expect(found).not.toContain('R')
    expect(found).not.toContain('Go')
    expect(found).not.toContain('Java')
  })
})

describe('sections', () => {
  it.each([
    ['Preferred Qualifications', 'preferred'],
    ['Basic Qualifications', 'required'],
    ["What you'll do", 'responsibilities'],
    ['Nice to have', 'preferred'],
    ['Benefits & Perks', 'benefits'],
    ['About Us', 'about'],
    ['How to apply', 'application'],
    [null, 'other'],
  ])('%s -> %s', (heading, kind) => {
    expect(classifySection(heading)).toBe(kind)
  })
})

describe('work arrangement and employment type', () => {
  it('reads common phrasing', () => {
    expect(arrangementOf('TELECOMMUTE')).toBe('remote')
    expect(arrangementOf('Boston, MA (Hybrid)')).toBe('hybrid')
    expect(arrangementOf('This role is on-site five days a week')).toBe('onsite')
    expect(normalizeEmploymentType('FULL_TIME')).toBe('Full-time')
    expect(normalizeEmploymentType('Summer Intern')).toBe('Internship')
  })
})
