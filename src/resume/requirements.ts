import type { Evidence } from '@/domain/evidence'
import type { JobExtraction, QualificationCategory, QualificationKind } from '@/domain/job'

export interface UnrecognizedRequirement {
  kind: QualificationKind
  evidence: Evidence
}

/** Categories other rules already check (eligibility compares them with the profile). */
const HANDLED: QualificationCategory[] = ['education', 'graduation', 'gpa', 'authorization']

/**
 * Required or preferred requirements that name no skill ApplyWise recognizes and that no other rule
 * checks, for example "2+ years of patient care experience" in a field without a skill collection yet.
 * They are kept and shown for the applicant to review, never counted and never silently dropped.
 */
export function unrecognizedRequirements(job: Pick<JobExtraction, 'qualifications'>): UnrecognizedRequirement[] {
  return job.qualifications
    .filter((q) => !q.categories.includes('skill') && !q.categories.every((category) => HANDLED.includes(category)))
    .map((q) => ({ kind: q.kind, evidence: q.evidence }))
}
