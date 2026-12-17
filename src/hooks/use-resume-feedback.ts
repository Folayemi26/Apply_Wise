import { useEffect, useMemo, useState } from 'react'
import { defaultFeedbackProvider, type FeedbackProvider } from '@/ai/resume-feedback-provider'
import type { JobExtraction } from '@/domain/job'
import type { ResumeSummary } from '@/domain/resume'
import { env } from '@/lib/env'
import { feedbackAvailability, feedbackKey, FeedbackSession, type FeedbackState, sameKey } from '@/services/resume-feedback'
import { useAppStore } from '@/state/use-app-store'

/**
 * AI feedback for one resume version and the scanned posting, kept in memory only. The flow resets
 * whenever the version, its file, the posting, or the cloud AI setting changes, and when the panel
 * closes, so an old reply never shows against new content.
 */
export function useResumeFeedback(resume: ResumeSummary | undefined, job: JobExtraction | null, provider: FeedbackProvider | null = defaultFeedbackProvider()) {
  const aiMode = useAppStore((s) => s.settings.aiMode)
  const cloudAiAcceptedAt = useAppStore((s) => s.consent.cloudAiAcceptedAt)
  const available = feedbackAvailability({ backendConfigured: env.backendConfigured && provider !== null, aiMode, cloudAiAcceptedAt })
  const [state, setState] = useState<FeedbackState>({ phase: 'idle' })
  const session = useMemo(() => new FeedbackSession(setState), [])
  const key = resume && job ? feedbackKey(resume, job) : null

  useEffect(() => {
    session.sync(key, available)
  }, [session, key?.resumeId, key?.resumeHash, key?.jobHash, available]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => session.reset(), [session])

  // Belt and braces: between a change and the reset effect, never render a flow for other content.
  const visible: FeedbackState = state.phase !== 'idle' && available === 'ready' && key && sameKey(state.key, key) ? state : { phase: 'idle' }

  return {
    available,
    state: visible,
    /** Opens the confirm step. Returns false when there's no text to send. */
    prepare: () => (resume && job && available === 'ready' ? session.prepare(resume, job) : false),
    send: () => (provider && available === 'ready' ? session.send(provider) : Promise.resolve()),
    reset: () => session.reset(),
  }
}
