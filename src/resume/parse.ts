import { MAX_RESUME_BYTES, type ResumeFormat, ResumeError, type ResumeSection } from '@/domain/resume'
import { detectSections } from './sections'

export interface ParsedResume {
  format: ResumeFormat
  mimeType: string
  text: string
  pageCount: number | null
  sections: ResumeSection[]
  contentHash: string
}

export interface Extractors {
  pdf: (data: Uint8Array) => Promise<{ text: string; pageCount: number }>
  docx: (data: ArrayBuffer) => Promise<{ text: string }>
}

const browserExtractors: Extractors = {
  pdf: async (data) => (await import('./pdf-browser')).extractPdfInBrowser(data),
  docx: async (data) => (await import('./docx-text')).extractDocxText(data),
}

const MIME: Record<ResumeFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

/** Fewer letters than this means there's no usable text layer (a scan or a picture of a resume). */
const MIN_LETTERS = 40

function startsWith(bytes: Uint8Array, signature: number[], offset = 0) {
  return signature.every((byte, index) => bytes[offset + index] === byte)
}

function containsUtf16(bytes: Uint8Array, text: string) {
  const needle = [...text].flatMap((char) => [char.charCodeAt(0), 0])
  outer: for (let i = 0; i <= bytes.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer
    return true
  }
  return false
}

/** Identifies the file by its content, not its name or the browser's guess at its type. */
export function sniffFormat(bytes: Uint8Array): ResumeFormat {
  // "%PDF-" may follow a little junk; the PDF spec allows it within the first 1024 bytes.
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024))
  if (head.includes('%PDF-')) return 'pdf'
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return 'docx'
  // Encrypted Word files (and old .doc files) are OLE compound files, not zip archives.
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    if (containsUtf16(bytes, 'EncryptionInfo')) {
      throw new ResumeError('encrypted', 'This Word file is password-protected. Remove the password, then upload it again.')
    }
    throw new ResumeError('unsupported', 'Old .doc files aren’t supported. Save it as .docx or PDF, then upload it.')
  }
  throw new ResumeError('unsupported', 'Only PDF and DOCX resumes are supported.')
}

/** Tidies extracted text: one space between words, no trailing spaces, at most one blank line in a row. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[  -​ 　\t]/g, ' ')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Checks and reads a resume file entirely in this browser. Throws a `ResumeError` with a message the
 * user can act on. Nothing is uploaded anywhere.
 */
export async function readResumeFile(file: Blob, extractors: Extractors = browserExtractors): Promise<ParsedResume> {
  if (file.size === 0) throw new ResumeError('empty', 'This file is empty.')
  if (file.size > MAX_RESUME_BYTES) {
    throw new ResumeError('too_large', `This file is over ${MAX_RESUME_BYTES / 1024 / 1024} MB. Upload a smaller PDF or DOCX.`)
  }
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  const format = sniffFormat(bytes)
  const contentHash = await sha256(buffer)

  let raw: string
  let pageCount: number | null = null
  if (format === 'pdf') {
    // pdf.js takes ownership of the bytes it's given, so pass a copy.
    const result = await extractors.pdf(bytes.slice())
    raw = result.text
    pageCount = result.pageCount
  } else {
    raw = (await extractors.docx(buffer)).text
  }

  const text = normalizeText(raw)
  const letters = text.replace(/[^\p{L}]/gu, '').length
  if (letters < MIN_LETTERS) {
    throw new ResumeError(
      'no_text',
      format === 'pdf'
        ? 'No text could be found in this PDF. It may be a scan or an image, and ApplyWise can’t read text from images. Upload a PDF exported from your editor, or a DOCX.'
        : 'No text could be found in this Word file.',
    )
  }
  return { format, mimeType: MIME[format], text, pageCount, sections: detectSections(text), contentHash }
}
