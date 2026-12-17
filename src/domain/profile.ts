import { z } from 'zod'
import { DegreeLevelSchema } from './job'

/**
 * How the applicant is (or would be) authorized to work in the U.S.
 * `null` in the profile means "prefer not to say".
 */
export const WorkAuthorizationSchema = z.enum([
  'citizen',
  'permanent_resident',
  'f1_cpt_opt',
  'f1_stem_opt',
  'h1b',
  'needs_sponsorship_other',
  'no_sponsorship_needed_other',
])
export type WorkAuthorization = z.infer<typeof WorkAuthorizationSchema>

export const WORK_AUTHORIZATION_LABELS: Record<WorkAuthorization, string> = {
  citizen: 'U.S. citizen',
  permanent_resident: 'U.S. permanent resident (green card)',
  f1_cpt_opt: 'F-1 student (CPT or OPT)',
  f1_stem_opt: 'F-1 student (STEM OPT)',
  h1b: 'H-1B (would need a transfer)',
  needs_sponsorship_other: 'Other status, needs sponsorship',
  no_sponsorship_needed_other: 'Other status, no sponsorship needed',
}

/**
 * The optional applicant profile. Every field can be left empty. It is stored
 * only in this browser and is never sent to the AI backend.
 */
export const ProfileSchema = z.object({
  /** Highest degree completed or in progress. */
  degreeLevel: DegreeLevelSchema.nullable(),
  fieldsOfStudy: z.array(z.string().trim().min(1).max(80)).max(10),
  currentlyEnrolled: z.boolean().nullable(),
  /** Expected or actual graduation, `YYYY-MM`. */
  graduation: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).nullable(),
  gpa: z
    .object({ value: z.number().min(0), scale: z.number().positive().max(100) })
    .refine((gpa) => gpa.value <= gpa.scale, { message: 'GPA cannot be higher than its scale' })
    .nullable(),
  yearsExperience: z.number().min(0).max(60).nullable(),
  /** Standard skill names (`SKILL_NAMES`), plus any unrecognized skills kept as typed. */
  skills: z.array(z.string()).max(200),
  workAuthorization: WorkAuthorizationSchema.nullable(),
})
export type Profile = z.infer<typeof ProfileSchema>

export const emptyProfile: Profile = {
  degreeLevel: null,
  fieldsOfStudy: [],
  currentlyEnrolled: null,
  graduation: null,
  gpa: null,
  yearsExperience: null,
  skills: [],
  workAuthorization: null,
}

export function isProfileEmpty(profile: Profile): boolean {
  return Object.values(profile).every((value) => value === null || (Array.isArray(value) && value.length === 0))
}
