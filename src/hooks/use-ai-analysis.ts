import { useCallback, useEffect } from 'react'
import { aiEnabled, runAiAnalysis } from '@/services/ai-analysis'
import { appStore } from '@/state/app-store'
import { useAppStore } from '@/state/use-app-store'

/**
 * Side panel only: starts AI analysis for the current job when AI is on and
 * no result exists for this posting yet. Returns a manual refresh.
 */
export function useAiAnalysis() {
  const contentHash = useAppStore((s) => s.current.extraction?.contentHash ?? null)
  const aiHash = useAppStore((s) => s.current.ai.contentHash)
  const aiStatus = useAppStore((s) => s.current.ai.status)
  const aiMode = useAppStore((s) => s.settings.aiMode)

  useEffect(() => {
    const job = appStore.getState().current.extraction
    if (!job || !aiEnabled()) return
    if (aiHash === contentHash && aiStatus !== 'idle') return
    void runAiAnalysis(job)
  }, [contentHash, aiHash, aiStatus, aiMode])

  return useCallback(() => {
    const job = appStore.getState().current.extraction
    if (job) void runAiAnalysis(job, { force: true })
  }, [])
}
