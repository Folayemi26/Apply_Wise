import { Bookmark, BookmarkCheck, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { JobExtraction } from '@/domain/job'
import type { SavedJob } from '@/domain/saved-job'
import { useSavedJobs } from '@/hooks/use-saved-jobs'

/**
 * Saves the analyzed posting, or shows that it's saved. Clicking "Saved" opens it through `onOpen`.
 * Nothing leaves the browser.
 */
export function SaveJobButton({
  job,
  onOpen,
  size = 'sm',
  className,
}: {
  job: JobExtraction
  onOpen: (saved: SavedJob) => void
  size?: 'sm' | 'default'
  className?: string
}) {
  const { savedFor, save, loading, error } = useSavedJobs()
  const [busy, setBusy] = useState(false)
  const saved = savedFor(job.canonicalUrl)

  if (saved) {
    return (
      <Button
        size={size}
        variant="soft"
        className={className}
        onClick={() => onOpen(saved)}
        aria-label="Saved. Open in your saved jobs"
        data-testid="save-job"
        data-saved="true"
      >
        <BookmarkCheck /> Saved
      </Button>
    )
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size={size}
        variant="outline"
        className={className}
        disabled={loading || busy}
        data-testid="save-job"
        data-saved="false"
        onClick={async () => {
          setBusy(true)
          try {
            await save(job)
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Bookmark />} Save job
      </Button>
      {error && (
        <span role="alert" className="text-destructive max-w-56 text-right text-xs leading-snug">
          {error}
        </span>
      )}
    </span>
  )
}
