import type { Evidence } from './evidence'
import type { QualificationKind } from './job'

export type RequirementStatus = 'met' | 'potential_gap' | 'not_met' | 'unknown'

export type RequirementCategory = 'education' | 'field_of_study' | 'graduation' | 'gpa' | 'experience' | 'skills' | 'authorization'

/** One stated requirement compared against the applicant profile. */
export interface RequirementResult {
  id: string
  category: RequirementCategory
  label: string
  /** Required (mandatory) or preferred, as the posting states it. */
  kind: QualificationKind
  status: RequirementStatus
  /** Plain-language explanation of the status. */
  reasoning: string
  /** The posting text the requirement came from, plus the profile value it was compared with. */
  evidence: Evidence[]
}

export type EligibilityRecommendation = 'meets' | 'possible_gaps' | 'not_met' | 'insufficient'

export interface EligibilityResult {
  results: RequirementResult[]
  recommendation: EligibilityRecommendation
}

export const RECOMMENDATION_LABELS: Record<EligibilityRecommendation, string> = {
  meets: 'Meets stated requirements',
  possible_gaps: 'Possible gaps',
  not_met: "Doesn't meet a required item",
  insufficient: 'Not enough information',
}

export const STATUS_LABELS: Record<RequirementStatus, string> = {
  met: 'Meets',
  potential_gap: 'Possible gap',
  not_met: "Doesn't meet",
  unknown: 'Unknown',
}
