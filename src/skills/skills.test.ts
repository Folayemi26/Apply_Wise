import { describe, expect, it } from 'vitest'
import {
  COLLECTIONS,
  canonicalSkill,
  createDictionaryRecognizer,
  findSkillMatches,
  findSkills,
  isRecognizedSkill,
  MAX_SKILL_LENGTH,
  normalizeTerm,
  parseProfileSkills,
  recognizeSkills,
  SKILL_NAMES,
  type SkillRecognizer,
} from '.'
import { buildCanonicalIndex } from './normalize'

describe('skill collections', () => {
  it('covers technology, transferable skills, and several other industries', () => {
    expect(COLLECTIONS.map((c) => c.domain)).toEqual([
      'technology',
      'general',
      'finance',
      'accounting',
      'marketing',
      'consulting',
      'healthcare',
      'supply_chain',
    ])
    for (const collection of COLLECTIONS) expect(collection.skills.length).toBeGreaterThan(5)
  })

  it('never gives two skills the same standard name or term', () => {
    expect(new Set(SKILL_NAMES).size).toBe(SKILL_NAMES.length)
    for (const [term, entries] of buildCanonicalIndex()) {
      // One normalized term may only point at two skills when case tells them apart (none do today).
      expect(new Set(entries.map((e) => e.name)).size, `"${term}" belongs to ${entries.map((e) => e.name).join(' and ')}`).toBe(1)
    }
  })

  it('detects starter skills from every domain', () => {
    const samples: Record<string, [string, string]> = {
      technology: ['Experience with Python and Docker', 'Python'],
      general: ['Strong written communication skills', 'Written Communication'],
      finance: ['Build DCF models in Excel', 'DCF'],
      accounting: ['Knowledge of US GAAP and month-end close', 'GAAP'],
      marketing: ['Run SEO audits and Google Analytics reports', 'SEO'],
      consulting: ['Conduct market research for clients', 'Market Research'],
      healthcare: ['Current BLS certification and HIPAA training', 'BLS'],
      supply_chain: ['Manage inventory management in our ERP', 'Inventory Management'],
    }
    for (const [domain, [text, skill]] of Object.entries(samples)) expect(findSkills(text), domain).toContain(skill)
  })
})

describe('normalization', () => {
  it('maps synonyms and spelled-out forms to one standard name', () => {
    expect(findSkills('AB testing')).toEqual(['A/B Testing'])
    expect(findSkills('A/B testing')).toEqual(['A/B Testing'])
    expect(findSkills('discounted cash flow analysis')).toEqual(['DCF'])
    expect(findSkills('Charting in Epic EHR')).toEqual(['EHR'])
    expect(findSkills('Pull data from Bloomberg')).toEqual(['Bloomberg Terminal'])
  })

  it('keeps short case-sensitive names strict', () => {
    expect(findSkills('C-suite, R&D, and C++')).toEqual(['C++'])
    expect(findSkills('we seo-optimize pages')).toEqual([])
    expect(findSkills('a cpa exam')).toEqual([])
  })

  it('finds the standard name for a whole term, ignoring case, spacing, and hyphens', () => {
    expect(normalizeTerm('  Month-end   Close ')).toBe('month end close')
    expect(canonicalSkill('js')).toBe('JavaScript')
    expect(canonicalSkill('month end close')).toBe('Month-End Close')
    expect(canonicalSkill('Discounted cash flow')).toBe('DCF')
    expect(canonicalSkill('Bloomberg')).toBe('Bloomberg Terminal')
    expect(canonicalSkill('CPA')).toBe('CPA')
    expect(canonicalSkill('cpa')).toBeNull()
    expect(canonicalSkill('Python and Java')).toBeNull()
    expect(canonicalSkill('Wound care')).toBeNull()
  })
})

describe('recognizers', () => {
  it('lists matches in reading order with their source', () => {
    expect(findSkillMatches('Patient care and HIPAA; patient care again').map((m) => [m.name, m.index, m.source])).toEqual([
      ['Patient Care', 0, 'dictionary'],
      ['HIPAA', 17, 'dictionary'],
      ['Patient Care', 24, 'dictionary'],
    ])
  })

  it('merges another recognizer beside the dictionary without duplicates', () => {
    const contextual: SkillRecognizer = {
      id: 'stub',
      recognize: (text) => [
        { name: 'Wound Care', index: text.indexOf('wound'), match: 'wound dressing', source: 'dictionary' },
        { name: 'HIPAA', index: text.indexOf('HIPAA'), match: 'HIPAA', source: 'dictionary' },
      ],
    }
    const text = 'HIPAA training and wound dressing'
    expect(recognizeSkills(text).map((m) => m.name)).toEqual(['HIPAA'])
    expect(recognizeSkills(text, [createDictionaryRecognizer(), contextual]).map((m) => m.name)).toEqual(['HIPAA', 'Wound Care'])
  })

  it('only recognizes skills from the collections it is given', () => {
    const techOnly = createDictionaryRecognizer(COLLECTIONS.filter((c) => c.domain === 'technology'))
    expect(techOnly.recognize('Python and GAAP').map((m) => m.name)).toEqual(['Python'])
  })
})

describe('profile skills', () => {
  it('normalizes known skills and keeps unknown ones as typed, in order, without repeats', () => {
    expect(parseProfileSkills('js, Epic charting; month end close\nWound care, JavaScript, wound CARE, ')).toEqual([
      'JavaScript',
      'Epic charting',
      'Month-End Close',
      'Wound care',
    ])
    expect(isRecognizedSkill('JavaScript')).toBe(true)
    expect(isRecognizedSkill('Wound care')).toBe(false)
  })

  it('keeps the known skills inside a longer entry, as before', () => {
    expect(parseProfileSkills('Python and Java, Bloomberg')).toEqual(['Python', 'Java', 'Bloomberg Terminal'])
  })

  it('caps very long entries', () => {
    expect(parseProfileSkills('x'.repeat(200))[0]).toHaveLength(MAX_SKILL_LENGTH)
  })
})
