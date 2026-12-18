import { useCallback, useEffect, useRef, useState } from 'react'
import type { JobExtraction } from '@/domain/job'
import { type SavedJob, type SavedJobEdit, SavedJobError } from '@/domain/saved-job'
import {
  deleteSavedJob,
  keepSavedCopy,
  listSavedJobs,
  onSavedJobsChanged,
  saveJob,
  setChecklistItem,
  updateSavedCopy,
  updateSavedJob,
} from '@/storage/saved-jobs'

function messageFor(error: unknown): string {
  if (error instanceof SavedJobError) return error.message
  return 'Something went wrong while saving locally. Nothing was sent anywhere. Try again.'
}

export interface UseSavedJobs {
  jobs: SavedJob[]
  loading: boolean
  error: string | null
  clearError: () => void
  /** The saved record for a posting URL, if any. */
  savedFor: (url: string | null | undefined) => SavedJob | undefined
  save: (job: JobExtraction) => Promise<SavedJob | null>
  update: (id: string, edit: SavedJobEdit) => Promise<SavedJob | null>
  remove: (id: string) => Promise<boolean>
  /** Ticks or unticks a checklist item, saved straight away. */
  tick: (id: string, itemId: string, done: boolean) => Promise<SavedJob | null>
  /** Replaces the saved copy with the page as it is now. */
  updateCopy: (id: string, job: JobExtraction) => Promise<SavedJob | null>
  /** Keeps the saved copy and stops offering this version of the page. */
  keepCopy: (id: string, version: string) => Promise<SavedJob | null>
}

/** Saved jobs in this browser. Stays in step with other open ApplyWise pages. */
export function useSavedJobs(): UseSavedJobs {
  const [jobs, setJobs] = useState<SavedJob[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  const refresh = useCallback(async () => {
    try {
      const list = await listSavedJobs()
      if (mounted.current) setJobs(list)
    } catch (caught) {
      if (mounted.current) setError(messageFor(caught))
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void refresh()
    const stop = onSavedJobsChanged(() => void refresh())
    return () => {
      mounted.current = false
      stop()
    }
  }, [refresh])

  const run = useCallback(
    async <T,>(action: () => Promise<T>): Promise<T | null> => {
      setError(null)
      try {
        const result = await action()
        await refresh()
        return result
      } catch (caught) {
        if (mounted.current) setError(messageFor(caught))
        await refresh()
        return null
      }
    },
    [refresh],
  )

  const savedFor = useCallback((url: string | null | undefined) => (url ? jobs.find((job) => job.url === url) : undefined), [jobs])
  const save = useCallback((job: JobExtraction) => run(() => saveJob(job)), [run])
  const update = useCallback((id: string, edit: SavedJobEdit) => run(() => updateSavedJob(id, edit)), [run])
  const remove = useCallback(async (id: string) => (await run(async () => (await deleteSavedJob(id), true))) ?? false, [run])

  const tick = useCallback((id: string, itemId: string, done: boolean) => run(() => setChecklistItem(id, itemId, done)), [run])

  const updateCopy = useCallback((id: string, job: JobExtraction) => run(() => updateSavedCopy(id, job)), [run])
  const keepCopy = useCallback((id: string, version: string) => run(() => keepSavedCopy(id, version)), [run])

  return { jobs, loading, error, clearError: () => setError(null), savedFor, save, update, remove, tick, updateCopy, keepCopy }
}
