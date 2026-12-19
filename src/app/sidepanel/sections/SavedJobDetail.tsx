import { ArrowLeft, CalendarClock, ExternalLink, Lock, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { AUTHORIZATION_VARIANTS } from '@/components/AuthorizationBadge'
import { ProgressLine, TickBox } from '@/components/ChecklistTicks'
import { CompanyTile } from '@/components/CompanyTile'
import { Badge, type BadgeVariant, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  MAX_NOTES,
  type SavedJob,
  type SavedJobEdit,
  SavedJobEditSchema,
  STATUS_LABELS,
} from '@/domain/saved-job'
import { useResumes } from '@/hooks/use-resumes'
import { useSavedJobs } from '@/hooks/use-saved-jobs'
import { formatDate, formatDateTime } from '@/lib/format'
import { authorizationPill, checklistItems } from '@/lib/summaries'
import { type DeadlineTone, checklistProgress, deadlineCue, localIsoDate, timelineEvents } from '@/lib/tracker'
import { openWebUrl } from '@/services/tabs'

// Green only for an offer; closed outcomes stay neutral so a rejection isn't shouted.
export const STATUS_VARIANTS: Record<ApplicationStatus, BadgeVariant> = {
  interested: 'neutral',
  preparing: 'violet',
  applied: 'violet',
  online_assessment: 'warning',
  interview: 'warning',
  offer: 'success',
  rejected: 'neutral',
  withdrawn: 'neutral',
}

export const CUE_VARIANTS: Record<DeadlineTone, BadgeVariant> = {
  urgent: 'warning',
  soon: 'violet',
  passed: 'destructive',
  neutral: 'neutral',
}

const PLATFORM_LABELS = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  workday: 'Workday',
  linkedin: 'LinkedIn',
  generic: 'Company site',
} as const

interface Draft {
  status: ApplicationStatus
  deadline: string
  notes: string
  resumeId: string
}

function toDraft(saved: SavedJob): Draft {
  return { status: saved.status, deadline: saved.deadline ?? '', notes: saved.notes, resumeId: saved.resume?.id ?? '' }
}

/** Changes when the fields the form edits change, but not when a checklist item is ticked. */
function formKey(saved: SavedJob): string {
  return JSON.stringify(toDraft(saved))
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs leading-snug">{hint}</p>}
    </div>
  )
}

function StatusTimeline({ saved }: { saved: SavedJob }) {
  const events = timelineEvents(saved)
  return (
    <Card data-testid="saved-job-timeline">
      <CardContent className="space-y-3 pt-5">
        <p className="eyebrow">History</p>
        <ol className="relative space-y-3.5 pl-5">
          <span aria-hidden className="bg-border absolute top-1.5 bottom-1.5 left-[5px] w-px" />
          {events.map((event, index) => (
            <li key={`${event.at}-${index}`} className="relative" data-testid="timeline-event">
              <span
                aria-hidden
                className={`ring-card absolute top-1 -left-5 size-[11px] rounded-full ring-[3px] ${
                  event.kind === 'copy' ? 'bg-muted-foreground' : index === events.length - 1 || event.status === 'offer' ? 'bg-violet' : 'bg-violet/40'
                }`}
              />
              <p className="text-[13px] leading-snug font-medium">{event.label}</p>
              <p className="text-muted-foreground text-xs">{formatDateTime(event.at)}</p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}

/** One saved job: what it is, plus the status, deadline, resume, and notes the user keeps for it. */
export function SavedJobDetail({ saved, onBack }: { saved: SavedJob; onBack: () => void }) {
  const { update, remove, tick, error } = useSavedJobs()
  const { resumes } = useResumes()
  const [draft, setDraft] = useState<Draft>(() => toDraft(saved))
  const [savedNotice, setSavedNotice] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { job } = saved

  // The form's fields changed elsewhere (another ApplyWise page): show their latest values.
  // Ticking a checklist item doesn't touch them, so it keeps any unsaved typing.
  const [base, setBase] = useState(() => formKey(saved))
  useEffect(() => {
    if (formKey(saved) === base) return
    setBase(formKey(saved))
    setDraft(toDraft(saved))
  }, [saved, base])

  const set = (key: keyof Draft) => (event: { target: { value: string } }) => {
    setDraft((current) => ({ ...current, [key]: event.target.value }))
    setSavedNotice(false)
  }

  // A resume chosen earlier may have been deleted since; keep showing its name.
  const resumeOptions = resumes.map((resume) => ({ id: resume.id, name: resume.name }))
  if (saved.resume && !resumeOptions.some((option) => option.id === saved.resume!.id)) {
    resumeOptions.push({ id: saved.resume.id, name: `${saved.resume.name} (deleted)` })
  }

  const edit: SavedJobEdit = {
    status: draft.status,
    deadline: draft.deadline || null,
    notes: draft.notes,
    resume: draft.resumeId
      ? { id: draft.resumeId, name: resumes.find((r) => r.id === draft.resumeId)?.name ?? saved.resume?.name ?? 'Resume' }
      : null,
  }
  const parsed = SavedJobEditSchema.safeParse(edit)
  const pill = authorizationPill(job)
  const cue = deadlineCue(saved, localIsoDate())
  const items = checklistItems(job)
  const progress = checklistProgress(saved)
  const lastCopy = saved.copyUpdates.at(-1)
  const meta = [job.company.value, job.location.value].filter(Boolean).join(' · ')
  const deadlineHint =
    draft.deadline && draft.deadline === saved.deadline
      ? saved.deadlineSource === 'posting'
        ? 'From the posting.'
        : 'Added by you.'
      : job.deadline.value
        ? `The posting says ${formatDate(job.deadline.value)}.`
        : "The posting doesn't state one."

  return (
    <div className="space-y-4" data-testid="saved-job-detail">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
        <ArrowLeft /> All saved jobs
      </Button>

      <div className="flex items-center gap-3.5">
        <CompanyTile name={job.company.value ?? job.title.value} size="lg" />
        <div className="min-w-0 space-y-1">
          {meta && <p className="eyebrow truncate">{meta}</p>}
          <h2 className="display text-[22px] leading-[1.15]" data-testid="saved-job-title">
            {job.title.value ?? 'Untitled job'}
          </h2>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={AUTHORIZATION_VARIANTS[pill.status]}>
          <StatusDot />
          {pill.label}
        </Badge>
        {cue.tone !== 'neutral' && (
          <Badge variant={CUE_VARIANTS[cue.tone]} data-testid="saved-job-cue">
            <CalendarClock />
            {cue.label}
          </Badge>
        )}
        <Button size="sm" variant="link" className="h-7 px-1" onClick={() => openWebUrl(saved.url)}>
          <ExternalLink /> Open posting
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        Saved {formatDate(localIsoDate(saved.savedAt))} from {PLATFORM_LABELS[job.platform]}
        {lastCopy ? `, saved copy updated ${formatDate(localIsoDate(lastCopy))}` : ''}. The details above are from the posting as it
        was then.
      </p>

      {items.length > 0 && (
        <Card data-testid="saved-job-checklist">
          <CardContent className="space-y-3 pt-5">
            <div className="flex items-end justify-between gap-3">
              <p className="eyebrow">Application checklist</p>
              <span className="text-muted-foreground text-[11px]">Ticks save as you go</span>
            </div>
            <ProgressLine progress={progress} />
            <ul className="divide-y">
              {items.map((item) => {
                const done = saved.checklist.includes(item.id)
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-3 py-2.5">
                      <TickBox
                        label={item.title}
                        checked={done}
                        onChange={(checked) => tick(saved.id, item.id, checked)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-[13px] leading-snug font-medium ${done ? 'text-muted-foreground line-through' : ''}`}>
                          {item.title}
                        </span>
                        <span className="text-muted-foreground block text-xs leading-snug">
                          {[item.requirement === 'required' ? 'Required' : item.requirement === 'optional' ? 'Not required' : null, item.detail]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!parsed.success) return
          const result = await update(saved.id, parsed.data)
          if (result) {
            setBase(formKey(result))
            setSavedNotice(true)
          }
        }}
      >
        <Card>
          <CardContent className="space-y-4 pt-5">
            <Field id="saved-status" label="Status">
              <NativeSelect id="saved-status" value={draft.status} onChange={set('status')}>
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="saved-deadline" label="Deadline" hint={deadlineHint}>
              <Input id="saved-deadline" type="date" value={draft.deadline} onChange={set('deadline')} className="w-fit" />
            </Field>
            <Field
              id="saved-resume"
              label="Resume used"
              hint={resumes.length === 0 && !saved.resume ? 'Upload resume versions in the Resume tab to pick one here.' : undefined}
            >
              <NativeSelect id="saved-resume" value={draft.resumeId} onChange={set('resumeId')}>
                <option value="">Not chosen</option>
                {resumeOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id="saved-notes" label="Notes" hint={`${draft.notes.length} / ${MAX_NOTES}`}>
              <Textarea
                id="saved-notes"
                value={draft.notes}
                onChange={set('notes')}
                placeholder="Contacts, referrals, interview dates, anything to remember"
                className="min-h-24"
              />
            </Field>
          </CardContent>
        </Card>

        <p className="text-muted-foreground flex gap-2 text-xs leading-snug">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Saved jobs and notes stay in this browser and are never sent anywhere.
        </p>

        {!parsed.success && (
          <p role="alert" className="text-destructive text-[13px]">
            {parsed.error.issues[0]?.message ?? 'Check the fields above.'}
          </p>
        )}
        {error && (
          <p role="alert" className="text-destructive text-[13px]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={!parsed.success}>
            Save changes
          </Button>
          {confirmDelete ? (
            <>
              <Button
                type="button"
                variant="destructive"
                onClick={async () => {
                  if (await remove(saved.id)) onBack()
                }}
              >
                <Trash2 /> Delete this job
              </Button>
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(true)}>
              <Trash2 /> Delete
            </Button>
          )}
          {savedNotice && (
            <span role="status" className="text-success text-[13px] font-medium">
              Saved
            </span>
          )}
        </div>
      </form>

      <StatusTimeline saved={saved} />
    </div>
  )
}
