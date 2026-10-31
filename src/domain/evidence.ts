import { z } from 'zod'

export const EvidenceSourceSchema = z.enum([
  'job_description',
  'structured_data',
  'application_form',
  'page_metadata',
  'resume',
  'profile',
])
export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>

/** A verbatim snippet and where it was found. */
export const EvidenceSchema = z.object({
  text: z.string(),
  source: EvidenceSourceSchema,
  /** Human-readable location, e.g. `Section "Requirements"` or `Form field "Resume/CV"`. */
  location: z.string(),
})
export type Evidence = z.infer<typeof EvidenceSchema>

export const ExtractionMethodSchema = z.enum(['structured_data', 'page_layout', 'rule', 'ai'])
export type ExtractionMethod = z.infer<typeof ExtractionMethodSchema>

export const FieldStatusSchema = z.enum(['found', 'not_found', 'needs_verification'])
export type FieldStatus = z.infer<typeof FieldStatusSchema>

/** A single extracted value with its provenance. */
export function fieldSchema<T extends z.ZodType>(value: T) {
  return z.object({
    value: value.nullable(),
    status: FieldStatusSchema,
    evidence: z.array(EvidenceSchema),
    method: ExtractionMethodSchema.nullable(),
    extractedAt: z.iso.datetime(),
  })
}

export interface Field<T> {
  value: T | null
  status: FieldStatus
  evidence: Evidence[]
  method: ExtractionMethod | null
  extractedAt: string
}

export function found<T>(value: T, evidence: Evidence[], method: ExtractionMethod, at: string): Field<T> {
  return { value, status: 'found', evidence, method, extractedAt: at }
}

export function notFound<T>(at: string): Field<T> {
  return { value: null, status: 'not_found', evidence: [], method: null, extractedAt: at }
}
