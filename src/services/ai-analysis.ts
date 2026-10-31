import { buildAnalyzeRequest } from '@/ai/request'
import { mergeAiSignals } from '@/ai/merge'
import { type AnalysisProvider, defaultProvider } from '@/ai/provider'
import { verifyAnalysis } from '@/ai/verify'
import type { JobExtraction } from '@/domain/job'
import type { SponsorshipAssessment } from '@/domain/sponsorship'
import { env } from '@/lib/env'
import { assessSponsorship } from '@/rules/sponsorship'
import { type AiState, appStore } from '@/state/app-store'
import { getCachedAnalysis, putCachedAnalysis } from '@/storage/analysis-cache'

/** Bump when the prompt or contract changes so old cached output isn't reused. */
const CACHE_VERSION = 'v1'

export function aiEnabled(): boolean {
  const { settings, consent } = appStore.getState()
  return env.backendConfigured && settings.aiMode === 'cloud' && consent.cloudAiAcceptedAt !== null
}

/**
 * Runs (or loads from cache) the AI analysis for `job`, verifies every quote
 * against the posting, and records the result in the shared store.
 */
export async function runAiAnalysis(
  job: JobExtraction,
  { force = false, provider = defaultProvider() }: { force?: boolean; provider?: AnalysisProvider | null } = {},
): Promise<void> {
  const { setAi } = appStore.getState()
  if (!provider || !aiEnabled()) return
  const key = `${CACHE_VERSION}:${job.contentHash}`
  setAi(job.contentHash, { status: 'running', error: null })
  try {
    let entry = force ? null : await getCachedAnalysis(key)
    if (!entry) {
      const analysis = await provider.analyze(buildAnalyzeRequest(job))
      const createdAt = Date.now()
      await putCachedAnalysis(key, analysis, createdAt)
      entry = { analysis, createdAt }
    }
    setAi(job.contentHash, {
      status: 'done',
      result: verifyAnalysis(entry.analysis, job),
      analyzedAt: new Date(entry.createdAt).toISOString(),
      error: null,
    })
  } catch (error) {
    setAi(job.contentHash, { status: 'error', error: error instanceof Error ? error.message : String(error) })
  }
}

/** Rule assessment, plus verified AI signals when an AI result matches this job. */
export function assessmentFor(job: JobExtraction, ai: AiState): SponsorshipAssessment {
  const rules = assessSponsorship(job)
  return ai.status === 'done' && ai.result && ai.contentHash === job.contentHash
    ? mergeAiSignals(rules, ai.result.sponsorshipSignals)
    : rules
}
