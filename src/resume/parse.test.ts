// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAX_RESUME_BYTES, ResumeError } from '@/domain/resume'
import { extractDocxText } from './docx-text'
import { type Extractors, normalizeText, readResumeFile, sniffFormat } from './parse'
import { extractPdfText, textFromItems } from './pdf-text'

const FIXTURES = path.resolve(import.meta.dirname, '../../fixtures/resumes')
const fixture = (name: string) => new Blob([readFileSync(path.join(FIXTURES, name))])

// Node has no Web Worker, so tests use pdf.js's Node build. The extension uses the bundled worker
// (src/resume/pdf-browser.ts), which the browser tests exercise.
const nodeExtractors: Extractors = {
  pdf: async (data) => extractPdfText(await import('pdfjs-dist/legacy/build/pdf.mjs'), data),
  docx: extractDocxText,
}

async function errorCode(name: string | Blob) {
  try {
    await readResumeFile(typeof name === 'string' ? fixture(name) : name, nodeExtractors)
  } catch (error) {
    if (error instanceof ResumeError) return error.code
    throw error
  }
  return 'ok'
}

describe('readResumeFile', () => {
  it('reads a text PDF line by line', async () => {
    const parsed = await readResumeFile(fixture('resume-text.pdf'), nodeExtractors)
    expect(parsed.format).toBe('pdf')
    expect(parsed.pageCount).toBe(1)
    expect(parsed.text.split('\n').slice(0, 3)).toEqual([
      'Avery Chen',
      'avery.chen@example.com | (555) 010-2030 | linkedin.com/in/avery-chen-example',
      'Summary',
    ])
    expect(parsed.sections.map((s) => s.kind)).toEqual(['contact', 'summary', 'education', 'experience', 'projects', 'skills', 'other'])
    expect(parsed.sections.find((s) => s.kind === 'skills')?.text).toBe('Python, Java, TypeScript, React, SQL, Git, Linux')
    expect(parsed.contentHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('reads a DOCX and classifies an unknown capitalized heading as other', async () => {
    const parsed = await readResumeFile(fixture('resume-data.docx'), nodeExtractors)
    expect(parsed.format).toBe('docx')
    expect(parsed.pageCount).toBeNull()
    expect(parsed.sections.map((s) => [s.kind, s.heading])).toEqual([
      ['contact', null],
      ['experience', 'PROFESSIONAL EXPERIENCE'],
      ['education', 'EDUCATION'],
      ['skills', 'SKILLS'],
      ['other', 'RESEARCH POSTERS'],
      ['other', 'VOLUNTEERING'],
    ])
  })

  it('puts a resume without headings in a single other section', async () => {
    const parsed = await readResumeFile(fixture('resume-no-headings.docx'), nodeExtractors)
    expect(parsed.sections.map((s) => s.kind)).toEqual(['other'])
  })

  it.each([
    ['empty.pdf', 'empty'],
    ['picture.pdf', 'unsupported'],
    ['not-a-resume.docx', 'unsupported'],
    ['resume-scanned.pdf', 'no_text'],
    ['resume-encrypted.pdf', 'encrypted'],
    ['resume-encrypted.docx', 'encrypted'],
    ['resume-corrupted.pdf', 'corrupted'],
    ['resume-corrupted.docx', 'corrupted'],
  ])('%s → %s', async (name, code) => {
    expect(await errorCode(name)).toBe(code)
  })

  it('rejects files over the size limit before reading them', async () => {
    const big = new Blob([new Uint8Array(MAX_RESUME_BYTES + 1)])
    expect(await errorCode(big)).toBe('too_large')
  })

  it('reports an extractor failure as a clear error instead of retrying another way', async () => {
    const failing: Extractors = { ...nodeExtractors, pdf: () => Promise.reject(new ResumeError('extraction_failed', 'worker failed')) }
    await expect(readResumeFile(fixture('resume-text.pdf'), failing)).rejects.toMatchObject({ code: 'extraction_failed' })
  })

  it('hashes identical bytes identically', async () => {
    const a = await readResumeFile(fixture('resume-text.pdf'), nodeExtractors)
    const b = await readResumeFile(fixture('resume-text.pdf'), nodeExtractors)
    expect(a.contentHash).toBe(b.contentHash)
  })
})

describe('sniffFormat', () => {
  it('identifies files by content, not name', () => {
    expect(sniffFormat(new TextEncoder().encode('%PDF-1.7\n'))).toBe('pdf')
    expect(sniffFormat(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0]))).toBe('docx')
    expect(() => sniffFormat(new TextEncoder().encode('{\\rtf1'))).toThrow(ResumeError)
  })

  it('explains that old .doc files need converting', () => {
    const doc = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0])
    expect(() => sniffFormat(doc)).toThrow(/\.doc files/)
  })
})

describe('text helpers', () => {
  it('normalizes spacing and blank lines', () => {
    expect(normalizeText(' a  b \r\n\r\n\r\n\tc ')).toBe('a b\n\nc')
  })

  it('breaks lines on end-of-line markers and baseline changes', () => {
    const item = (str: string, y: number, hasEOL = false) => ({ str, hasEOL, transform: [1, 0, 0, 1, 0, y] })
    expect(textFromItems([item('Avery', 700), item(' Chen', 700, true), item('Skills', 680), item('Python', 660), { type: 'beginMarkedContent' }])).toBe(
      'Avery Chen\nSkills\nPython',
    )
  })
})
