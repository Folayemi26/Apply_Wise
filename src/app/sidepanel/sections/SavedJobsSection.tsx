import { Bookmark, CalendarClock, ChevronRight } from 'lucide-react'
import { CompanyTile } from '@/components/CompanyTile'
import { SaveJobButton } from '@/components/SaveJobButton'
import { SectionHeader } from '@/components/SectionHeader'
import { LoadingState, StateMessage } from '@/components/StateMessage'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { type SavedJob, STATUS_LABELS } from '@/domain/saved-job'
import { useSavedJobs } from '@/hooks/use-saved-jobs'
import { formatDate, relativeTime } from '@/lib/format'
import { useAppStore } from '@/state/use-app-store'
import { SavedJobDetail, STATUS_VARIANTS } from './SavedJobDetail'

function SavedRow({ saved, onOpen }: { saved: SavedJob; onOpen: () => void }) {
  const { job } = saved
  const meta = [job.company.value, job.location.value].filter(Boolean).join(' · ')
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover:bg-secondary/60 focus-visible:ring-ring/50 flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left outline-none focus-visible:ring-[3px]"
        data-testid="saved-job-row"
      >
        <CompanyTile name={job.company.value ?? job.title.value} size="sm" />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block truncate text-[14px] font-semibold">{job.title.value ?? 'Untitled job'}</span>
          {meta && <span className="text-muted-foreground block truncate text-xs">{meta}</span>}
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Badge variant={STATUS_VARIANTS[saved.status]} data-testid="saved-job-status">
              {STATUS_LABELS[saved.status]}
            </Badge>
            <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
              <CalendarClock className="size-3.5" aria-hidden />
              {saved.deadline ? `Apply by ${formatDate(saved.deadline)}` : 'No deadline'}
            </span>
          </span>
        </span>
        <span className="text-muted-foreground hidden shrink-0 text-[11px] xs:inline">
          Updated {relativeTime(new Date(saved.updatedAt).toISOString())}
        </span>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </button>
    </li>
  )
}

/** The application tracker: saved jobs, each with its status, deadline, notes, and resume used. */
export function SavedJobsSection() {
  const { jobs, loading, error, savedFor } = useSavedJobs()
  const openId = useAppStore((s) => s.ui.savedJobId)
  const openSavedJob = useAppStore((s) => s.openSavedJob)
  const current = useAppStore((s) => (s.current.status === 'ready' ? s.current.extraction : null))

  if (loading) return <LoadingState label="Loading saved jobs" />

  const open = openId ? jobs.find((saved) => saved.id === openId) : undefined
  if (open) return <SavedJobDetail saved={open} onBack={() => openSavedJob(null)} />

  const currentUnsaved = current && !savedFor(current.canonicalUrl) ? current : null

  return (
    <>
      <SectionHeader
        eyebrow="Application tracker"
        title="Saved applications"
        action={jobs.length ? <Badge variant="violet">{jobs.length} saved</Badge> : undefined}
      />

      {error && (
        <p role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      )}

      {currentUnsaved && (
        <Card className="flex items-center gap-3 p-4" data-testid="save-current">
          <CompanyTile name={currentUnsaved.company.value ?? currentUnsaved.title.value} size="sm" />
          <span className="min-w-0 flex-1">
            <span className="text-muted-foreground block text-xs">This page</span>
            <span className="block truncate text-[14px] font-semibold">{currentUnsaved.title.value ?? 'Untitled job'}</span>
          </span>
          <SaveJobButton job={currentUnsaved} onOpen={(saved) => openSavedJob(saved.id)} />
        </Card>
      )}

      {jobs.length === 0 ? (
        <StateMessage icon={<Bookmark />} title="No saved applications yet">
          Analyze a job posting and press <strong>Save job</strong> to keep it here with its status, deadline, and notes.
          Saved jobs stay in this browser.
        </StateMessage>
      ) : (
        <Card className="px-2 py-1">
          <ul className="divide-y" data-testid="saved-job-list">
            {jobs.map((saved) => (
              <SavedRow key={saved.id} saved={saved} onOpen={() => openSavedJob(saved.id)} />
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
