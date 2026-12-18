import { type ApplicationStatus, OPEN_STATUSES, type SavedJob, STATUS_LABELS } from '@/domain/saved-job'
import { formatDate } from './format'
import { checklistItems } from './summaries'

/** Today's date in the user's time zone, `YYYY-MM-DD`. */
export function localIsoDate(now = Date.now()): string {
  const date = new Date(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Whole calendar days from `today` to `deadline` (both `YYYY-MM-DD`); negative once it has passed. */
export function daysUntil(deadline: string, today: string): number {
  const utc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return Date.UTC(y!, m! - 1, d!)
  }
  return Math.round((utc(deadline) - utc(today)) / 86_400_000)
}

/** Deadlines this close count as coming up. */
export const COMING_UP_DAYS = 14

export type DeadlineTone = 'urgent' | 'soon' | 'passed' | 'neutral'

export interface DeadlineCue {
  label: string
  tone: DeadlineTone
}

/**
 * How to show a saved job's deadline. Countdowns only while the user hasn't applied yet;
 * after that the date is just a record, so it isn't flagged.
 */
export function deadlineCue(saved: Pick<SavedJob, 'deadline' | 'status'>, today: string): DeadlineCue {
  if (!saved.deadline) return { label: 'No deadline', tone: 'neutral' }
  const plain = { label: `Apply by ${formatDate(saved.deadline)}`, tone: 'neutral' } as const
  if (!OPEN_STATUSES.includes(saved.status)) return plain
  const days = daysUntil(saved.deadline, today)
  if (days < 0) return { label: 'Deadline passed', tone: 'passed' }
  if (days === 0) return { label: 'Due today', tone: 'urgent' }
  if (days === 1) return { label: 'Due tomorrow', tone: 'urgent' }
  if (days <= 3) return { label: `Due in ${days} days`, tone: 'urgent' }
  if (days <= COMING_UP_DAYS) return { label: `Due in ${days} days`, tone: 'soon' }
  return plain
}

/** Open applications whose deadline is today or within the next two weeks, soonest first. */
export function comingUp(jobs: SavedJob[], today: string): SavedJob[] {
  return jobs
    .filter((saved) => {
      if (!saved.deadline || !OPEN_STATUSES.includes(saved.status)) return false
      const days = daysUntil(saved.deadline, today)
      return days >= 0 && days <= COMING_UP_DAYS
    })
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!) || b.updatedAt - a.updatedAt)
}

/** Open applications whose deadline has passed. */
export function overdue(jobs: SavedJob[], today: string): SavedJob[] {
  return jobs.filter((saved) => saved.deadline && OPEN_STATUSES.includes(saved.status) && daysUntil(saved.deadline, today) < 0)
}

export type SortOrder = 'updated' | 'deadline' | 'company'

export const SORT_LABELS: Record<SortOrder, string> = {
  updated: 'Recently updated',
  deadline: 'Deadline, soonest first',
  company: 'Company, A to Z',
}

export interface TrackerView {
  query: string
  status: ApplicationStatus | 'all'
  sort: SortOrder
}

export const DEFAULT_VIEW: TrackerView = { query: '', status: 'all', sort: 'updated' }

function matches(saved: SavedJob, words: string[]): boolean {
  if (!words.length) return true
  const text = [saved.job.title.value, saved.job.company.value, saved.notes].filter(Boolean).join('\n').toLowerCase()
  return words.every((word) => text.includes(word))
}

const byText = (a: string | null, b: string | null) => {
  if (a && b) return a.localeCompare(b, undefined, { sensitivity: 'base' })
  return a ? -1 : b ? 1 : 0
}

/** The saved jobs the list shows: searched (title, company, notes), filtered by status, and sorted. */
export function viewSavedJobs(jobs: SavedJob[], view: TrackerView): SavedJob[] {
  const words = view.query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = jobs.filter((saved) => (view.status === 'all' || saved.status === view.status) && matches(saved, words))
  const recent = (a: SavedJob, b: SavedJob) => b.updatedAt - a.updatedAt
  switch (view.sort) {
    case 'deadline':
      // Jobs without a deadline go last.
      return shown.sort((a, b) => byText(a.deadline, b.deadline) || recent(a, b))
    case 'company':
      return shown.sort((a, b) => byText(a.job.company.value, b.job.company.value) || recent(a, b))
    default:
      return shown.sort(recent)
  }
}

export interface ChecklistProgress {
  done: number
  total: number
}

/** Ticked items out of the checklist found in the saved posting. Ticks for items no longer listed don't count. */
export function checklistProgress(saved: SavedJob): ChecklistProgress {
  const items = checklistItems(saved.job)
  return { done: items.filter((item) => saved.checklist.includes(item.id)).length, total: items.length }
}

// --- History -------------------------------------------------------------------

export interface TimelineEvent {
  at: number
  label: string
  kind: 'saved' | 'status' | 'copy'
  status?: ApplicationStatus
}

/** The job's history: when it was saved, each status change, and each update of the saved copy, oldest first. */
export function timelineEvents(saved: SavedJob): TimelineEvent[] {
  const [first, ...rest] = saved.history
  const events: TimelineEvent[] = [
    { at: first!.at, label: `Saved as ${STATUS_LABELS[first!.status]}`, kind: 'saved', status: first!.status },
    ...rest.map((change) => ({ at: change.at, label: `Status: ${STATUS_LABELS[change.status]}`, kind: 'status' as const, status: change.status })),
    ...saved.copyUpdates.map((at) => ({ at, label: 'Saved copy updated from the posting', kind: 'copy' as const })),
  ]
  // Stable, so same-moment events keep the order above.
  return events.sort((a, b) => a.at - b.at)
}

// --- CSV export ----------------------------------------------------------------

/** Quotes a cell, and stops spreadsheet apps from running text that starts like a formula. */
export function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text
}

const COLUMNS = [
  'Job title',
  'Company',
  'Location',
  'Status',
  'Deadline',
  'Resume used',
  'Checklist done',
  'Notes',
  'Saved on',
  'Last updated',
  'Posting link',
] as const

/** Every saved job as CSV, one row each, for a spreadsheet. Starts with a byte-order mark so Excel reads it as UTF-8. */
export function savedJobsCsv(jobs: SavedJob[]): string {
  const rows = jobs.map((saved) => {
    const progress = checklistProgress(saved)
    return [
      saved.job.title.value,
      saved.job.company.value,
      saved.job.location.value,
      STATUS_LABELS[saved.status],
      saved.deadline,
      saved.resume?.name,
      progress.total ? `${progress.done} of ${progress.total}` : '',
      saved.notes,
      localIsoDate(saved.savedAt),
      localIsoDate(saved.updatedAt),
      saved.url,
    ]
  })
  return `\uFEFF${[COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export function csvFileName(now = Date.now()): string {
  return `applywise-saved-jobs-${localIsoDate(now)}.csv`
}
