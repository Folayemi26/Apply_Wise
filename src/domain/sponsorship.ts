import type { Evidence } from './evidence'

/** The employer's explicit position, per the posting. */
export type SponsorshipCategory = 'available' | 'unavailable' | 'restrictions' | 'unclear'

export type FieldMethod = 'rule' | 'ai'

export interface AuthField<S extends string> {
  status: S | 'needs_verification'
  evidence: Evidence[]
  method: FieldMethod | null
}

export type ProgramStatus = 'accepted' | 'excluded' | 'mentioned' | 'not_mentioned'

/**
 * Work authorization assessment built from explicit statements only. Every
 * non-default status carries the sentences it came from.
 */
export interface SponsorshipAssessment {
  category: SponsorshipCategory
  /** True when the posting contradicts itself (or rules and AI disagree). */
  conflict: boolean
  /** The extraction was incomplete, so missing statements prove nothing. */
  incomplete: boolean
  categoryEvidence: Evidence[]
  currentAuthorization: AuthField<'required' | 'not_stated'>
  futureSponsorship: AuthField<'permitted' | 'prohibited' | 'unknown'>
  citizenship: AuthField<'citizens_only' | 'citizens_or_permanent_residents' | 'not_stated'>
  permanentAuthorization: AuthField<'required' | 'not_stated'>
  cpt: AuthField<ProgramStatus>
  opt: AuthField<ProgramStatus>
  stemOpt: AuthField<ProgramStatus>
  h1b: AuthField<'sponsors' | 'does_not_sponsor' | 'mentioned' | 'not_mentioned'>
  clearance: AuthField<'required' | 'preferred' | 'not_stated'>
  exportControl: AuthField<'required' | 'not_stated'>
  screeningQuestions: Evidence[]
}

export const CATEGORY_LABELS: Record<SponsorshipCategory, string> = {
  available: 'Sponsorship explicitly available',
  unavailable: 'Sponsorship explicitly unavailable',
  restrictions: 'Authorization restrictions present',
  unclear: 'Not specified or unclear',
}
