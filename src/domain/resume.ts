import { z } from 'zod'

export const MAX_RESUME_BYTES = 5 * 1024 * 1024
export const MAX_RESUMES = 10
export const MAX_RESUME_NAME = 80

export const SectionKindSchema = z.enum(['contact', 'summary', 'education', 'experience', 'projects', 'skills', 'other'])
export type SectionKind = z.infer<typeof SectionKindSchema>

export const SECTION_LABELS: Record<SectionKind, string> = {
  contact: 'Contact',
  summary: 'Summary',
  education: 'Education',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Skills',
  other: 'Other',
}

export const ResumeSectionSchema = z.object({
  kind: SectionKindSchema,
  /** The heading line exactly as it appeared, or null for text before the first heading. */
  heading: z.string().nullable(),
  text: z.string(),
})
export type ResumeSection = z.infer<typeof ResumeSectionSchema>

export const ResumeFormatSchema = z.enum(['pdf', 'docx'])
export type ResumeFormat = z.infer<typeof ResumeFormatSchema>

export const ResumeNameSchema = z.string().trim().min(1, 'Enter a name.').max(MAX_RESUME_NAME, `Use ${MAX_RESUME_NAME} characters or fewer.`)

/** What the list and preview need. Never includes the file itself. */
export const ResumeSummarySchema = z.object({
  id: z.string().min(1),
  name: ResumeNameSchema,
  fileName: z.string(),
  format: ResumeFormatSchema,
  mimeType: z.string(),
  size: z.number().int().positive().max(MAX_RESUME_BYTES),
  /** SHA-256 of the file bytes, used to spot duplicate uploads. */
  contentHash: z.string().regex(/^[0-9a-f]{64}$/),
  uploadedAt: z.number().int(),
  pageCount: z.number().int().positive().nullable(),
  text: z.string(),
  sections: z.array(ResumeSectionSchema),
})
export type ResumeSummary = z.infer<typeof ResumeSummarySchema>

/** One IndexedDB record: the original file and everything read from it, so deleting it removes both. */
export interface StoredResume extends ResumeSummary {
  file: Blob
}

export type ResumeErrorCode =
  | 'empty'
  | 'too_large'
  | 'unsupported'
  | 'encrypted'
  | 'corrupted'
  | 'no_text'
  | 'extraction_failed'
  | 'duplicate'
  | 'limit_reached'
  | 'quota'
  | 'storage_busy'
  | 'not_found'
  | 'invalid_name'

/** A failure the user can act on. `message` is shown as is. */
export class ResumeError extends Error {
  readonly code: ResumeErrorCode
  constructor(code: ResumeErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'ResumeError'
    this.code = code
  }
}
