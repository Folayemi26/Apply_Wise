import { useCallback, useEffect, useRef, useState } from 'react'
import { ResumeError, type ResumeSummary } from '@/domain/resume'
import { readResumeFile } from '@/resume/parse'
import { addResume, deleteResume, listResumes, renameResume } from '@/storage/resumes'

function messageFor(error: unknown): string {
  if (error instanceof ResumeError) return error.message
  return 'Something went wrong while saving your resume locally. Nothing was sent anywhere. Try again.'
}

export interface UseResumes {
  resumes: ResumeSummary[]
  loading: boolean
  /** File name being read, while an upload is in progress. */
  reading: string | null
  error: string | null
  clearError: () => void
  upload: (file: File) => Promise<ResumeSummary | null>
  rename: (id: string, name: string) => Promise<boolean>
  remove: (id: string) => Promise<void>
}

/** Resume versions stored in this browser, with upload, rename, and delete. */
export function useResumes(): UseResumes {
  const [resumes, setResumes] = useState<ResumeSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [reading, setReading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  const refresh = useCallback(async () => {
    try {
      const list = await listResumes()
      if (mounted.current) setResumes(list)
    } catch (caught) {
      if (mounted.current) setError(messageFor(caught))
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void refresh()
    return () => {
      mounted.current = false
    }
  }, [refresh])

  const upload = useCallback(
    async (file: File) => {
      setError(null)
      setReading(file.name)
      try {
        const parsed = await readResumeFile(file)
        const saved = await addResume({ file, fileName: file.name, parsed })
        await refresh()
        return saved
      } catch (caught) {
        if (mounted.current) setError(messageFor(caught))
        return null
      } finally {
        if (mounted.current) setReading(null)
      }
    },
    [refresh],
  )

  const rename = useCallback(
    async (id: string, name: string) => {
      setError(null)
      try {
        await renameResume(id, name)
        await refresh()
        return true
      } catch (caught) {
        if (mounted.current) setError(messageFor(caught))
        return false
      }
    },
    [refresh],
  )

  const remove = useCallback(
    async (id: string) => {
      setError(null)
      try {
        await deleteResume(id)
      } catch (caught) {
        if (mounted.current) setError(messageFor(caught))
      }
      await refresh()
    },
    [refresh],
  )

  return { resumes, loading, reading, error, clearError: () => setError(null), upload, rename, remove }
}
