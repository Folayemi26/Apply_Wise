import {
  FEEDBACK_REQUEST_VERSION,
  MAX_POSTING_BLOCK_CHARS,
  MAX_POSTING_BLOCKS,
  MAX_POSTING_CHARS,
  MAX_RESUME_CHARS,
  MAX_RESUME_SECTION_CHARS,
  MAX_RESUME_SECTIONS,
  type ResumeFeedbackRequest,
  ResumeFeedbackRequestSchema,
} from '@shared/resume-feedback-contract.ts'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'
import { canonicalSkill } from '@/skills'
import { redact } from './request'

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const PHONE = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g
const URL_WITH_SCHEME = /\b(?:https?:\/\/|www\.)[^\s<>"'|,;)]+/gi
// Bare links such as linkedin.com/in/name or avery.dev/java.
const BARE_LINK = /\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|dev|co|edu|me|ai|app|info|us|uk|ca|tech|site|page|xyz)(?:\/[^\s<>"'|,;)]*)?\b/gi
export const REMOVED = '[removed]'

/** Replaces emails, phone numbers, and links with "[removed]" and counts them. */
export function redactResumeText(text: string): { text: string; removed: number } {
  let removed = 0
  const replace = (value: string, pattern: RegExp) =>
    value.replace(pattern, (match) => {
      // A skill name that looks like a link, such as ASP.NET, stays.
      if (pattern === BARE_LINK && canonicalSkill(match)) return match
      removed++
      return REMOVED
    })
  const result = [EMAIL, URL_WITH_SCHEME, BARE_LINK, PHONE].reduce(replace, text)
  return { text: result, removed }
}

/** Cuts `text` to at most `max` characters, at a word boundary when one is near. */
function cut(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false }
  const slice = text.slice(0, max)
  const space = slice.lastIndexOf(' ')
  return { text: (space > max * 0.8 ? slice.slice(0, space) : slice).trimEnd(), truncated: true }
}

/**
 * The complete payload for AI resume feedback: the posting (as job analysis sends it) and one resume
 * version without its contact section, with contact details and links removed and sizes capped. The
 * profile, file, file name, version name, other versions, and form answers are never included.
 */
export function buildFeedbackRequest(
  job: Pick<JobExtraction, 'title' | 'company' | 'blocks'>,
  resume: Pick<ResumeSummary, 'sections'>,
): ResumeFeedbackRequest {
  const blocks: ResumeFeedbackRequest['posting']['blocks'] = []
  let postingBudget = MAX_POSTING_CHARS
  const postingBlocks = job.blocks.filter((block) => block.kind !== 'heading' && block.text.trim())
  for (const block of postingBlocks) {
    if (blocks.length >= MAX_POSTING_BLOCKS || postingBudget <= 0) break
    const { text, truncated } = cut(redact(block.text.trim()), Math.min(MAX_POSTING_BLOCK_CHARS, postingBudget))
    if (!text) break
    blocks.push({ section: block.section?.slice(0, 200) ?? null, text, truncated })
    postingBudget -= text.length
  }

  const sections: ResumeFeedbackRequest['resume']['sections'] = []
  let resumeBudget = MAX_RESUME_CHARS
  let removedItems = 0
  const sendable = resume.sections.filter((section) => section.kind !== 'contact' && section.text.trim())
  for (const section of sendable) {
    if (sections.length >= MAX_RESUME_SECTIONS || resumeBudget <= 0) break
    const redacted = redactResumeText(section.text.trim())
    const heading = section.heading ? redactResumeText(section.heading) : null
    const { text, truncated } = cut(redacted.text, Math.min(MAX_RESUME_SECTION_CHARS, resumeBudget))
    if (!text) break
    removedItems += redacted.removed + (heading?.removed ?? 0)
    sections.push({ kind: section.kind as Exclude<typeof section.kind, 'contact'>, heading: heading?.text.slice(0, 120) ?? null, text, truncated })
    resumeBudget -= text.length
  }

  return {
    version: FEEDBACK_REQUEST_VERSION,
    job: { title: job.title.value?.slice(0, 300) ?? null, company: job.company.value?.slice(0, 200) ?? null },
    posting: { blocks, omittedBlocks: postingBlocks.length - blocks.length },
    resume: { sections, omittedSections: sendable.length - sections.length, removedItems },
  }
}

/** The exact request body. The preview and the verification both read this string back. */
export function serializeFeedbackRequest(request: ResumeFeedbackRequest): string {
  return JSON.stringify(request)
}

/** Reads a serialized body back, checking it against the same schema the server uses. */
export function parseFeedbackBody(body: string): ResumeFeedbackRequest {
  return ResumeFeedbackRequestSchema.parse(JSON.parse(body))
}

/** Whether there is anything to send: at least one resume section and one posting block. */
export function canRequestFeedback(request: ResumeFeedbackRequest): boolean {
  return request.resume.sections.length > 0 && request.posting.blocks.length > 0
}
