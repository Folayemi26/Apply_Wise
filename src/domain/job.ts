import { z } from 'zod'
import { EvidenceSchema, EvidenceSourceSchema, fieldSchema } from './evidence'
import { WebUrlSchema } from './url'

export const PlatformSchema = z.enum(['greenhouse', 'lever', 'ashby', 'workday', 'linkedin', 'generic'])
export type Platform = z.infer<typeof PlatformSchema>

// ---------------------------------------------------------------------------
// Page snapshot: what the content script captures. Plain data only.
// ---------------------------------------------------------------------------

export const TextBlockSchema = z.object({
  text: z.string(),
  kind: z.enum(['heading', 'list_item', 'paragraph']),
  /** Nearest preceding heading, used to classify the block. */
  section: z.string().nullable(),
})
export type TextBlock = z.infer<typeof TextBlockSchema>

export const CapturedValueSchema = z.object({
  value: z.string(),
  source: EvidenceSourceSchema,
  location: z.string(),
})
export type CapturedValue = z.infer<typeof CapturedValueSchema>

export const CAPTURED_KEYS = [
  'title',
  'company',
  'location',
  'jobId',
  'employmentType',
  'workplaceType',
  'salary',
  'datePosted',
  'validThrough',
] as const
export type CapturedKey = (typeof CAPTURED_KEYS)[number]

export const FormFieldKindSchema = z.enum(['file', 'text', 'textarea', 'select', 'radio', 'checkbox', 'url', 'other'])
export type FormFieldKind = z.infer<typeof FormFieldKindSchema>

export const RequirementLevelSchema = z.enum(['required', 'optional', 'conditional', 'unknown'])
export type RequirementLevel = z.infer<typeof RequirementLevelSchema>

/** A visible application form field. Only labels and constraints, never values. */
export const FormFieldSchema = z.object({
  label: z.string(),
  kind: FormFieldKindSchema,
  required: RequirementLevelSchema,
  accept: z.string().nullable(),
  maxLength: z.number().int().nullable(),
  options: z.array(z.string()),
  hint: z.string().nullable(),
})
export type FormField = z.infer<typeof FormFieldSchema>

export const PageSnapshotSchema = z.object({
  url: WebUrlSchema,
  canonicalUrl: WebUrlSchema,
  pageTitle: z.string(),
  platform: PlatformSchema,
  capturedAt: z.iso.datetime(),
  /** False if the page never finished rendering job content before the timeout. */
  ready: z.boolean(),
  values: z.partialRecord(z.enum(CAPTURED_KEYS), CapturedValueSchema),
  blocks: z.array(TextBlockSchema),
  /** Where the description came from, e.g. `Greenhouse job description`. */
  descriptionLocation: z.string(),
  form: z.array(FormFieldSchema).nullable(),
})
export type PageSnapshot = z.infer<typeof PageSnapshotSchema>

// ---------------------------------------------------------------------------
// Job extraction: structured fields derived from a snapshot by rules.
// ---------------------------------------------------------------------------

export const DegreeLevelSchema = z.enum(['high_school', 'associate', 'bachelor', 'master', 'doctorate'])
export type DegreeLevel = z.infer<typeof DegreeLevelSchema>

export const WorkArrangementSchema = z.enum(['remote', 'hybrid', 'onsite'])
export type WorkArrangement = z.infer<typeof WorkArrangementSchema>

export const QualificationKindSchema = z.enum(['required', 'preferred'])
export type QualificationKind = z.infer<typeof QualificationKindSchema>

export const QualificationCategorySchema = z.enum([
  'education',
  'graduation',
  'gpa',
  'experience',
  'skill',
  'authorization',
  'other',
])
export type QualificationCategory = z.infer<typeof QualificationCategorySchema>

export const QualificationSchema = z.object({
  id: z.string(),
  text: z.string(),
  kind: QualificationKindSchema,
  categories: z.array(QualificationCategorySchema),
  evidence: EvidenceSchema,
})
export type Qualification = z.infer<typeof QualificationSchema>

export const SkillMentionSchema = z.object({
  name: z.string(),
  kind: z.enum(['required', 'preferred', 'mentioned']),
  evidence: EvidenceSchema,
})
export type SkillMention = z.infer<typeof SkillMentionSchema>

/** Year-month bounds, formatted `YYYY-MM`. */
export const GraduationWindowSchema = z.object({
  earliest: z.string().regex(/^\d{4}-\d{2}$/).nullable(),
  latest: z.string().regex(/^\d{4}-\d{2}$/).nullable(),
})
export type GraduationWindow = z.infer<typeof GraduationWindowSchema>

export const EducationRequirementSchema = z.object({
  levels: z.array(DegreeLevelSchema),
  fields: z.array(z.string()),
  currentlyEnrolled: z.boolean(),
})
export type EducationRequirement = z.infer<typeof EducationRequirementSchema>

export const SalarySchema = z.object({
  text: z.string(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  period: z.enum(['hour', 'week', 'month', 'year']).nullable(),
})
export type Salary = z.infer<typeof SalarySchema>

export const JobExtractionSchema = z.object({
  id: z.string(),
  url: WebUrlSchema,
  canonicalUrl: WebUrlSchema,
  platform: PlatformSchema,
  extractedAt: z.iso.datetime(),
  /** Hash of the description text, for detecting changes on revisit. */
  contentHash: z.string(),
  ready: z.boolean(),

  title: fieldSchema(z.string()),
  company: fieldSchema(z.string()),
  jobId: fieldSchema(z.string()),
  location: fieldSchema(z.string()),
  employmentType: fieldSchema(z.string()),
  workArrangement: fieldSchema(WorkArrangementSchema),
  startDate: fieldSchema(z.string()),
  duration: fieldSchema(z.string()),
  /** ISO date `YYYY-MM-DD`. */
  deadline: fieldSchema(z.string()),
  salary: fieldSchema(SalarySchema),
  education: fieldSchema(EducationRequirementSchema),
  graduation: fieldSchema(GraduationWindowSchema),
  gpa: fieldSchema(z.object({ minimum: z.number(), scale: z.number(), kind: QualificationKindSchema })),
  experience: fieldSchema(z.object({ minYears: z.number(), kind: QualificationKindSchema })),

  responsibilities: z.array(EvidenceSchema),
  qualifications: z.array(QualificationSchema),
  skills: z.array(SkillMentionSchema),
  authorizationStatements: z.array(EvidenceSchema),
  applicationForm: z.array(FormFieldSchema).nullable(),

  blocks: z.array(TextBlockSchema),
  descriptionLocation: z.string(),
  /** Names of fields that could not be found on the page. */
  missing: z.array(z.string()),
})
export type JobExtraction = z.infer<typeof JobExtractionSchema>
