import { type AnalyzeJobRequest, MAX_BLOCK_CHARS, MAX_BLOCKS } from '@shared/contract.ts'
import type { JobExtraction } from '@/domain/job'

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const PHONE = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g

/** Removes recruiter emails and phone numbers that sometimes appear in postings. */
export function redact(text: string): string {
  return text.replace(EMAIL, '[email removed]').replace(PHONE, '[phone removed]')
}

/**
 * The only data sent for AI analysis: public posting text and visible
 * application question labels. No profile, resume, or form answers.
 */
export function buildAnalyzeRequest(job: JobExtraction): AnalyzeJobRequest {
  return {
    job: { title: job.title.value, company: job.company.value, location: job.location.value },
    blocks: job.blocks
      .filter((block) => block.kind !== 'heading')
      .slice(0, MAX_BLOCKS)
      .map((block) => ({ text: redact(block.text).slice(0, MAX_BLOCK_CHARS), section: block.section })),
    formQuestions: (job.applicationForm ?? []).map((field) => redact(field.label).slice(0, 500)).slice(0, 80),
  }
}
