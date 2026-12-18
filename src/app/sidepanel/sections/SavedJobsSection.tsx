import { Bookmark, CalendarClock, ChevronRight, Download, ListChecks, Search, SearchX } from 'lucide-react'
import { useState } from 'react'
import { CompanyTile } from '@/components/CompanyTile'
import { SaveJobButton } from '@/components/SaveJobButton'
import { SectionHeader } from '@/components/SectionHeader'
import { LoadingState, StateMessage } from '@/components/StateMessage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { APPLICATION_STATUSES, type SavedJob, STATUS_LABELS } from '@/domain/saved-job'
import { useSavedJobs } from '@/hooks/use-saved-jobs'
import { relativeTime } from '@/lib/format'
import {
  checklistProgress,
  comingUp,
  csvFileName,
  DEFAULT_VIEW,
  deadlineCue,
  localIsoDate,
  overdue,
  SORT_LABELS,
  type SortOrder,
  savedJobsCsv,
  type TrackerView,
  viewSavedJobs,
} from '@/lib/tracker'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/state/use-app-store'
import { CUE_VARIANTS, SavedJobDetail, STATUS_VARIANTS } from './SavedJobDetail'

const CUE_TEXT = {
  urgent: 'text-warning font-semibold',
  soon: 'text-violet font-semibold',
  passed: 'text-destructive font-semibold',
  neutral: 'text-muted-foreground',
} as const

function SavedRow({ saved, today, onOpen }: { saved: SavedJob; today: string; onOpen: () => void }) {
  const { job } = saved
  const meta = [job.company.value, job.location.value].filter(Boolean).join(' · ')
  const cue = deadlineCue(saved, today)
  const progress = checklistProgress(saved)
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
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Badge variant={STATUS_VARIANTS[saved.status]} data-testid="saved-job-status">
              {STATUS_LABELS[saved.status]}
            </Badge>
            <span className={cn('inline-flex items-center gap-1 text-xs', CUE_TEXT[cue.tone])} data-testid="saved-job-deadline">
              <CalendarClock className="size-3.5" aria-hidden />
              {cue.label}
            </span>
            {progress.total > 0 && (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-xs" data-testid="saved-job-checklist">
                <ListChecks className="size-3.5" aria-hidden />
                {progress.done}/{progress.total}
                <span className="sr-only"> checklist items done</span>
              </span>
            )}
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

/** Deadlines in the next two weeks for jobs not yet applied to, plus a note on any that slipped past. */
function ComingUp({ jobs, today, onOpen }: { jobs: SavedJob[]; today: string; onOpen: (id: string) => void }) {
  const upcoming = comingUp(jobs, today)
  const missed = overdue(jobs, today).length
  if (!upcoming.length && !missed) return null
  return (
    <Card className="space-y-2 p-4" data-testid="coming-up">
      <p className="eyebrow">Coming up</p>
      {upcoming.length > 0 ? (
        <ul className="space-y-1">
          {upcoming.slice(0, 3).map((saved) => {
            const cue = deadlineCue(saved, today)
            return (
              <li key={saved.id}>
                <button
                  type="button"
                  onClick={() => onOpen(saved.id)}
                  className="hover:bg-secondary/60 focus-visible:ring-ring/50 -mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2 rounded-lg px-1.5 py-1 text-left outline-none focus-visible:ring-[3px]"
                >
                  <Badge variant={CUE_VARIANTS[cue.tone]} className="min-w-[5.75rem]">
                    {cue.label}
                  </Badge>
                  <span className="min-w-0 truncate text-[13px] font-medium">
                    {saved.job.title.value ?? 'Untitled job'}
                    {saved.job.company.value && <span className="text-muted-foreground font-normal"> · {saved.job.company.value}</span>}
                  </span>
                </button>
              </li>
            )
          })}
          {upcoming.length > 3 && <li className="text-muted-foreground text-xs">and {upcoming.length - 3} more in the next two weeks</li>}
        </ul>
      ) : (
        <p className="text-muted-foreground text-[13px]">No deadlines in the next two weeks.</p>
      )}
      {missed > 0 && (
        <p className="text-destructive text-xs">
          {missed} deadline{missed === 1 ? ' has' : 's have'} passed on jobs you haven’t applied to yet.
        </p>
      )}
    </Card>
  )
}

/** Saves the CSV through the browser's own download, without the downloads permission. */
function downloadCsv(jobs: SavedJob[]) {
  const url = URL.createObjectURL(new Blob([savedJobsCsv(jobs)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = csvFileName()
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The application tracker: saved jobs, each with its status, deadline, checklist, notes, and resume used. */
export function SavedJobsSection() {
  const { jobs, loading, error, savedFor } = useSavedJobs()
  const openId = useAppStore((s) => s.ui.savedJobId)
  const openSavedJob = useAppStore((s) => s.openSavedJob)
  const current = useAppStore((s) => (s.current.status === 'ready' ? s.current.extraction : null))
  const [view, setView] = useState<TrackerView>(DEFAULT_VIEW)

  if (loading) return <LoadingState label="Loading saved jobs" />

  const open = openId ? jobs.find((saved) => saved.id === openId) : undefined
  if (open) return <SavedJobDetail saved={open} onBack={() => openSavedJob(null)} />

  const currentUnsaved = current && !savedFor(current.canonicalUrl) ? current : null
  const today = localIsoDate()
  const shown = viewSavedJobs(jobs, view)
  const filtered = view.query.trim() !== '' || view.status !== 'all'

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
        <>
          <ComingUp jobs={jobs} today={today} onOpen={openSavedJob} />

          <div className="space-y-2" data-testid="saved-job-tools">
            <div className="relative">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
              <Input
                type="search"
                aria-label="Search saved jobs"
                placeholder="Search title, company, or notes"
                value={view.query}
                onChange={(event) => setView((v) => ({ ...v, query: event.target.value }))}
                className="bg-card pl-9"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <NativeSelect
                aria-label="Filter by status"
                value={view.status}
                onChange={(event) => setView((v) => ({ ...v, status: event.target.value as TrackerView['status'] }))}
                className="bg-card"
              >
                <option value="all">All statuses</option>
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]} ({jobs.filter((saved) => saved.status === status).length})
                  </option>
                ))}
              </NativeSelect>
              <NativeSelect
                aria-label="Sort"
                value={view.sort}
                onChange={(event) => setView((v) => ({ ...v, sort: event.target.value as SortOrder }))}
                className="bg-card"
              >
                {(Object.keys(SORT_LABELS) as SortOrder[]).map((sort) => (
                  <option key={sort} value={sort}>
                    {SORT_LABELS[sort]}
                  </option>
                ))}
              </NativeSelect>
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => downloadCsv(jobs)}>
                <Download /> Export CSV
              </Button>
            </div>
            {filtered && shown.length > 0 && (
              <p className="text-muted-foreground text-xs" role="status" data-testid="saved-job-count">
                Showing {shown.length} of {jobs.length}
              </p>
            )}
          </div>

          {shown.length === 0 ? (
            <StateMessage
              icon={<SearchX />}
              title="No saved jobs match"
              action={
                <Button variant="outline" size="sm" onClick={() => setView((v) => ({ ...v, query: '', status: 'all' }))}>
                  Clear search and filter
                </Button>
              }
            >
              Try another word, or show every status.
            </StateMessage>
          ) : (
            <Card className="px-2 py-1">
              <ul className="divide-y" data-testid="saved-job-list">
                {shown.map((saved) => (
                  <SavedRow key={saved.id} saved={saved} today={today} onOpen={() => openSavedJob(saved.id)} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </>
  )
}
