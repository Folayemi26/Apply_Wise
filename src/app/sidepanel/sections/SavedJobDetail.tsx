import { ArrowLeft, ExternalLink, Lock, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { AUTHORIZATION_VARIANTS } from '@/components/AuthorizationBadge'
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
import { formatDate } from '@/lib/format'
import { authorizationPill } from '@/lib/summaries'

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

function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs leading-snug">{hint}</p>}
    </div>
  )
}

/** One saved job: what it is, plus the status, deadline, resume, and notes the user keeps for it. */
export function SavedJobDetail({ saved, onBack }: { saved: SavedJob; onBack: () => void }) {
  const { update, remove, error } = useSavedJobs()
  const { resumes } = useResumes()
  const [draft, setDraft] = useState<Draft>(() => toDraft(saved))
  const [savedNotice, setSavedNotice] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { job } = saved

  // The record changed elsewhere (another ApplyWise page): show its latest values.
  const [base, setBase] = useState(saved.updatedAt)
  useEffect(() => {
    if (saved.updatedAt === base) return
    setBase(saved.updatedAt)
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
        <Button size="sm" variant="link" className="h-7 px-1" onClick={() => void chrome.tabs.create({ url: saved.url })}>
          <ExternalLink /> Open posting
        </Button>
      </div>
      <p className="text-muted-foreground text-xs">
        Saved {formatDate(new Date(saved.savedAt).toISOString().slice(0, 10))} from {PLATFORM_LABELS[job.platform]}. The details
        above are from the posting as it was then.
      </p>

      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault()
          if (!parsed.success) return
          const result = await update(saved.id, parsed.data)
          if (result) {
            setBase(result.updatedAt)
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
    </div>
  )
}
