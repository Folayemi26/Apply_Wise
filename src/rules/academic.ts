import type { GraduationWindow } from '@/domain/job'
import type { Profile } from '@/domain/profile'

/**
 * GPA and graduation checks shared by eligibility and resume suggestions, so the two always agree on
 * whether a profile meets a posting's minimum or window.
 */

/** A GPA converted to another scale, e.g. 4.5 / 5.0 on a 4.0 scale is 3.6. */
export function gpaOnScale(gpa: NonNullable<Profile['gpa']>, scale: number): number {
  return (gpa.value / gpa.scale) * scale
}

/** Whether a GPA meets a minimum stated on the posting's scale. */
export function meetsGpaMinimum(gpa: NonNullable<Profile['gpa']>, minimum: { minimum: number; scale: number }): boolean {
  return gpaOnScale(gpa, minimum.scale) + 1e-9 >= minimum.minimum
}

/** Where a `YYYY-MM` graduation month falls relative to a posting's window. */
export function graduationPlacement(month: string, window: GraduationWindow): 'too_early' | 'too_late' | 'within' {
  if (window.earliest !== null && month < window.earliest) return 'too_early'
  if (window.latest !== null && month > window.latest) return 'too_late'
  return 'within'
}
