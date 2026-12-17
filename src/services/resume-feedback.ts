import type { ResumeFeedbackRequest } from '@shared/resume-feedback-contract.ts'
import type { FeedbackProvider } from '@/ai/resume-feedback-provider'
import { buildFeedbackRequest, canRequestFeedback, parseFeedbackBody, serializeFeedbackRequest } from '@/ai/resume-feedback-request'
import { type VerifiedFeedback, verifyFeedback } from '@/ai/verify-feedback'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'

/** Identifies what a request is about. A reply only counts while all three still match. */
export interface FeedbackKey {
  resumeId: string
  /** Hash of the resume file the text was read from, so a re-read version counts as different. */
  resumeHash: string
  jobHash: string
}

export function feedbackKey(resume: Pick<ResumeSummary, 'id' | 'contentHash'>, job: Pick<JobExtraction, 'contentHash'>): FeedbackKey {
  return { resumeId: resume.id, resumeHash: resume.contentHash, jobHash: job.contentHash }
}

export function sameKey(a: FeedbackKey, b: FeedbackKey): boolean {
  return a.resumeId === b.resumeId && a.resumeHash === b.resumeHash && a.jobHash === b.jobHash
}

export type FeedbackState =
  | { phase: 'idle' }
  /** `body` is the exact string that Send transmits; `request` is that string parsed back, for the preview. */
  | { phase: 'confirm'; key: FeedbackKey; body: string; request: ResumeFeedbackRequest }
  | { phase: 'sending'; key: FeedbackKey; request: ResumeFeedbackRequest }
  | { phase: 'done'; key: FeedbackKey; result: VerifiedFeedback }
  | { phase: 'error'; key: FeedbackKey; message: string }

export type FeedbackAvailability = 'hidden' | 'off' | 'ready'

/** Hidden in builds without a backend; "off" until cloud AI is on and consented to. */
export function feedbackAvailability(input: { backendConfigured: boolean; aiMode: 'local' | 'cloud'; cloudAiAcceptedAt: string | null }): FeedbackAvailability {
  if (!input.backendConfigured) return 'hidden'
  return input.aiMode === 'cloud' && input.cloudAiAcceptedAt !== null ? 'ready' : 'off'
}

/**
 * One feedback flow at a time, held in memory only. Every send gets a generation number; resetting
 * (cancel, a different version or posting, a re-read file, or cloud AI turned off) bumps it and aborts
 * the request, so a late reply can never reappear.
 */
export class FeedbackSession {
  private generation = 0
  private controller: AbortController | null = null
  private current: FeedbackState = { phase: 'idle' }

  constructor(private readonly onChange: (state: FeedbackState) => void = () => {}) {}

  get state(): FeedbackState {
    return this.current
  }

  private set(state: FeedbackState) {
    this.current = state
    this.onChange(state)
  }

  /** Builds and serializes the payload for the confirm step. Nothing is sent. Returns false when there's nothing to send. */
  prepare(resume: ResumeSummary, job: JobExtraction): boolean {
    this.reset()
    const request = buildFeedbackRequest(job, resume)
    if (!canRequestFeedback(request)) return false
    const body = serializeFeedbackRequest(request)
    this.set({ phase: 'confirm', key: feedbackKey(resume, job), body, request: parseFeedbackBody(body) })
    return true
  }

  /** Sends the confirmed body. Only valid from the confirm step. */
  async send(provider: FeedbackProvider): Promise<void> {
    const state = this.current
    if (state.phase !== 'confirm') return
    const generation = ++this.generation
    const controller = new AbortController()
    this.controller = controller
    this.set({ phase: 'sending', key: state.key, request: state.request })
    try {
      const feedback = await provider.send(state.body, controller.signal)
      if (generation !== this.generation) return
      this.set({ phase: 'done', key: state.key, result: verifyFeedback(feedback, state.request) })
    } catch (error) {
      if (generation !== this.generation) return
      this.set({ phase: 'error', key: state.key, message: error instanceof Error ? error.message : 'AI feedback failed. Try again later.' })
    } finally {
      if (this.controller === controller) this.controller = null
    }
  }

  /** Cancels any request and forgets every result. */
  reset() {
    this.generation++
    this.controller?.abort()
    this.controller = null
    if (this.current.phase !== 'idle') this.set({ phase: 'idle' })
  }

  /** Drops the flow when it no longer matches what's on screen, or when AI isn't allowed any more. */
  sync(key: FeedbackKey | null, available: FeedbackAvailability) {
    const state = this.current
    if (state.phase === 'idle') return
    if (available !== 'ready' || !key || !sameKey(state.key, key)) this.reset()
  }
}
