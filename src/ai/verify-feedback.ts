import type { AiResumeFeedback, ResumeFeedbackRequest } from '@shared/resume-feedback-contract.ts'
import type { Evidence } from '@/domain/evidence'
import { type RewriteRejection, checkRewrite } from './rewrite-guard'
import { normalizeForMatch } from './verify'

const MIN_QUOTE_CHARS = 8
const MAX_POINTS = 10
const MAX_REWRITES = 5

export interface FeedbackPoint {
  kind: 'strength' | 'clarify'
  text: string
  resume: Evidence
  posting: Evidence
}

export interface FeedbackRewrite {
  /** The resume line being reworded, as quoted from what was sent. */
  original: Evidence
  posting: Evidence
  suggestion: string
  reason: string
}

export interface VerifiedFeedback {
  /** Shown only when at least one point survives, so it is grounded in quotes. */
  overview: string | null
  points: FeedbackPoint[]
  rewrites: FeedbackRewrite[]
  /** Items dropped because a resume or posting quote wasn't found in what was sent. */
  droppedUnquoted: number
  /** Rewordings dropped because they changed the facts of the original line, by reason. */
  droppedRewrites: Partial<Record<RewriteRejection, number>>
}

interface Source {
  norm: string
  location: string
}

/**
 * Keeps only feedback whose quotes appear in the exact payload that was sent: every item needs a resume
 * quote found in the sent resume sections and a posting quote found in the sent posting. Rewordings
 * must also pass `checkRewrite` against the quoted resume line.
 */
export function verifyFeedback(feedback: AiResumeFeedback, sent: ResumeFeedbackRequest): VerifiedFeedback {
  const resumeSources: Source[] = sent.resume.sections.map((section) => ({
    norm: normalizeForMatch(section.text),
    location: section.heading ? `Section "${section.heading}"` : 'Resume text',
  }))
  const postingSources: Source[] = [
    ...sent.posting.blocks.map((block) => ({
      norm: normalizeForMatch(block.text),
      location: block.section ? `Section "${block.section}"` : 'Job description',
    })),
    ...(sent.job.title ? [{ norm: normalizeForMatch(sent.job.title), location: 'Job title' }] : []),
  ]

  const locate = (quote: string, sources: Source[], source: Evidence['source']): Evidence | null => {
    const norm = normalizeForMatch(quote)
    if (norm.length < MIN_QUOTE_CHARS) return null
    const hit = sources.find((s) => s.norm.includes(norm))
    return hit ? { text: quote.trim(), source, location: `${hit.location} (quoted by AI)` } : null
  }

  let droppedUnquoted = 0
  const droppedRewrites: VerifiedFeedback['droppedRewrites'] = {}

  const points: FeedbackPoint[] = (['strength', 'clarify'] as const).flatMap((kind) =>
    feedback[kind === 'strength' ? 'strengths' : 'clarify'].flatMap((item) => {
      const resume = locate(item.resumeQuote, resumeSources, 'resume')
      const posting = locate(item.postingQuote, postingSources, 'job_description')
      if (!resume || !posting || !item.text.trim()) {
        droppedUnquoted++
        return []
      }
      return [{ kind, text: item.text.trim(), resume, posting }]
    }),
  )

  const rewrites: FeedbackRewrite[] = feedback.rewrites.flatMap((item) => {
    const original = locate(item.resumeQuote, resumeSources, 'resume')
    const posting = locate(item.postingQuote, postingSources, 'job_description')
    if (!original || !posting) {
      droppedUnquoted++
      return []
    }
    const check = checkRewrite(item.resumeQuote, item.suggestion)
    if (!check.ok) {
      droppedRewrites[check.reason] = (droppedRewrites[check.reason] ?? 0) + 1
      return []
    }
    return [{ original, posting, suggestion: item.suggestion.trim(), reason: item.reason.trim() }]
  })

  return {
    overview: points.length && feedback.overview.trim() ? feedback.overview.trim() : null,
    points: points.slice(0, MAX_POINTS),
    rewrites: rewrites.slice(0, MAX_REWRITES),
    droppedUnquoted,
    droppedRewrites,
  }
}

export function droppedRewriteCount(result: Pick<VerifiedFeedback, 'droppedRewrites'>): number {
  return Object.values(result.droppedRewrites).reduce((sum, count) => sum + (count ?? 0), 0)
}
