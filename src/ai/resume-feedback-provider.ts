import { type AiResumeFeedback, AiResumeFeedbackSchema } from '@shared/resume-feedback-contract.ts'
import { env } from '@/lib/env'

/** Swappable backend for resume feedback. It sends a body that was already built and previewed. */
export interface FeedbackProvider {
  send(body: string, signal: AbortSignal): Promise<AiResumeFeedback>
}

export class FeedbackError extends Error {}

const MESSAGES: Record<number, string> = {
  413: 'This resume and posting are too long to send.',
  422: 'The AI declined to review this resume.',
  429: 'Too many AI requests. Try again in a few minutes.',
}

/** Calls the `resume-feedback` Supabase Edge Function. */
export function createFeedbackProvider(url: string, anonKey: string, fetchImpl: typeof fetch = fetch): FeedbackProvider {
  return {
    async send(body, signal) {
      const response = await fetchImpl(`${url.replace(/\/$/, '')}/functions/v1/resume-feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        body,
        signal,
      })
      if (!response.ok) throw new FeedbackError(MESSAGES[response.status] ?? `AI feedback failed (${response.status}). Try again later.`)
      // Validate again on the client: the extension never trusts the network.
      const parsed = AiResumeFeedbackSchema.safeParse(await response.json().catch(() => null))
      if (!parsed.success) throw new FeedbackError('The AI returned feedback ApplyWise couldn’t read. Try again later.')
      return parsed.data
    },
  }
}

export function defaultFeedbackProvider(): FeedbackProvider | null {
  return env.supabaseUrl && env.supabaseAnonKey ? createFeedbackProvider(env.supabaseUrl, env.supabaseAnonKey) : null
}
