import { z } from 'zod'
import { JobExtractionSchema } from './job'
import { WebUrlSchema } from './url'

/** Mirrors `application_status` in the Supabase schema, so a future sync needs no mapping. */
export const APPLICATION_STATUSES = [
  'interested',
  'preparing',
  'applied',
  'online_assessment',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
] as const
export const ApplicationStatusSchema = z.enum(APPLICATION_STATUSES)
export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  interested: 'Interested',
  preparing: 'Preparing',
  applied: 'Applied',
  online_assessment: 'Online assessment',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
}

export const MAX_SAVED_JOBS = 200
export const MAX_NOTES = 5000
export const MAX_CHECKLIST_TICKS = 200

/** Statuses where the application deadline still matters, so its cues are shown. */
export const OPEN_STATUSES: readonly ApplicationStatus[] = ['interested', 'preparing']

/** A real calendar date, `YYYY-MM-DD`. */
export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a date.')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number)
    const date = new Date(Date.UTC(y!, m! - 1, d!))
    return date.getUTCFullYear() === y && date.getUTCMonth() === m! - 1 && date.getUTCDate() === d
  }, 'Enter a real date.')

export const NotesSchema = z.string().max(MAX_NOTES, `Keep notes to ${MAX_NOTES} characters or fewer.`)

export const StatusChangeSchema = z.object({ status: ApplicationStatusSchema, at: z.number().int() })
export type StatusChange = z.infer<typeof StatusChangeSchema>

export const SavedJobSchema = z.object({
  id: z.string().min(1),
  /** The posting's canonical URL; one saved record per posting. */
  url: WebUrlSchema,
  savedAt: z.number().int(),
  updatedAt: z.number().int(),
  status: ApplicationStatusSchema,
  /** Every status the job has had, oldest first. Shown as a timeline on the saved job's page. */
  history: z.array(StatusChangeSchema).min(1),
  deadline: IsoDateSchema.nullable(),
  /** `posting`: taken from the posting at save time. `user`: entered or changed by the user. */
  deadlineSource: z.enum(['posting', 'user']).nullable(),
  notes: NotesSchema,
  /** The resume version used, with its name at the time, so a deleted version still reads sensibly. */
  resume: z.object({ id: z.string().min(1), name: z.string() }).nullable(),
  /** Ids of the checklist items the user has ticked (see `checklistItems`). Records from 6.1 have none. */
  checklist: z.array(z.string().min(1).max(200)).max(MAX_CHECKLIST_TICKS).default([]),
  /** The analysis as it was when saved, so the job stays readable if the posting is taken down. */
  job: JobExtractionSchema,
  /** When the user replaced the saved copy with a newer version of the page, oldest first. */
  copyUpdates: z.array(z.number().int()).default([]),
  /** The page version (`pageVersion`) the user chose not to copy, so its changes aren't offered again. */
  keptVersion: z.string().max(64).nullable().default(null),
})
export type SavedJob = z.infer<typeof SavedJobSchema>

/** What the user can change after saving. */
export const SavedJobEditSchema = z.object({
  status: ApplicationStatusSchema,
  deadline: IsoDateSchema.nullable(),
  notes: NotesSchema,
  resume: z.object({ id: z.string().min(1), name: z.string() }).nullable(),
})
export type SavedJobEdit = z.infer<typeof SavedJobEditSchema>

export type SavedJobErrorCode = 'limit_reached' | 'quota' | 'storage_busy' | 'not_found' | 'invalid'

/** A failure the user can act on. `message` is shown as is. */
export class SavedJobError extends Error {
  readonly code: SavedJobErrorCode
  constructor(code: SavedJobErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'SavedJobError'
    this.code = code
  }
}
