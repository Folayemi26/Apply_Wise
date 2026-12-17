import { describe, expect, it } from 'vitest'
import { gpaOnScale, graduationPlacement, meetsGpaMinimum } from './academic'

describe('academic helpers', () => {
  it('converts a GPA between scales', () => {
    expect(gpaOnScale({ value: 4.5, scale: 5 }, 4)).toBeCloseTo(3.6)
    expect(gpaOnScale({ value: 3.6, scale: 4 }, 4)).toBe(3.6)
  })

  it('meets a minimum exactly, after conversion, and not below it', () => {
    const minimum = { minimum: 3, scale: 4 }
    expect(meetsGpaMinimum({ value: 3, scale: 4 }, minimum)).toBe(true)
    expect(meetsGpaMinimum({ value: 3.75, scale: 5 }, minimum)).toBe(true) // exactly 3.0 after conversion
    expect(meetsGpaMinimum({ value: 2.99, scale: 4 }, minimum)).toBe(false)
  })

  it('places a graduation month against open and closed windows', () => {
    expect(graduationPlacement('2028-05', { earliest: '2027-12', latest: '2028-06' })).toBe('within')
    expect(graduationPlacement('2027-12', { earliest: '2027-12', latest: '2028-06' })).toBe('within')
    expect(graduationPlacement('2027-11', { earliest: '2027-12', latest: '2028-06' })).toBe('too_early')
    expect(graduationPlacement('2028-07', { earliest: '2027-12', latest: '2028-06' })).toBe('too_late')
    expect(graduationPlacement('2030-01', { earliest: '2027-12', latest: null })).toBe('within')
    expect(graduationPlacement('2020-01', { earliest: null, latest: '2028-06' })).toBe('within')
  })
})
