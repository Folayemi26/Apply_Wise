import { CalendarClock, ClipboardCheck, ClipboardList, FileUp, Link2, PenLine, ShieldCheck, Video } from 'lucide-react'
import type { ReactNode } from 'react'
import { ProgressLine, TickBox } from '@/components/ChecklistTicks'
import { EvidenceList } from '@/components/Evidence'
import { InsightRow } from '@/components/InsightRow'
import { SaveJobButton } from '@/components/SaveJobButton'
import { SectionHeader } from '@/components/SectionHeader'
import { StateMessage } from '@/components/StateMessage'
import { Badge } from '@/components/ui/badge'
import { Card, HighlightCard } from '@/components/ui/card'
import type { RequirementLevel } from '@/domain/job'
import { useSavedJobs } from '@/hooks/use-saved-jobs'
import { formatDate } from '@/lib/format'
import { type ChecklistKind, checklistItems } from '@/lib/summaries'
import { useAppStore } from '@/state/use-app-store'

const KIND_ICONS: Record<ChecklistKind, ReactNode> = {
  upload: <FileUp />,
  written: <PenLine />,
  link: <Link2 />,
  authorization: <ShieldCheck />,
  question: <ClipboardList />,
  assessment: <ClipboardCheck />,
  material: <Video />,
}

const REQUIREMENT_LABELS: Record<RequirementLevel, string> = {
  required: 'Required',
  optional: 'Not required',
  conditional: 'Conditional',
  unknown: 'Unclear',
}

export function ChecklistSection() {
  const job = useAppStore((s) => s.current.extraction)
  const ready = useAppStore((s) => s.current.status === 'ready')
  const openSavedJob = useAppStore((s) => s.openSavedJob)
  const { savedFor, tick, error } = useSavedJobs()

  if (!job) {
    return (
      <>
        <SectionHeader eyebrow="Application prep" title="Your application checklist" />
        <StateMessage icon={<ClipboardCheck />} title="No checklist yet">
          Analyze a job posting or application page to collect the documents and questions it asks for.
        </StateMessage>
      </>
    )
  }

  const items = checklistItems(job)
  const required = items.filter((item) => item.requirement === 'required').length
  // Ticks belong to the saved job, so they're offered once the job is saved.
  const saved = savedFor(job.canonicalUrl)
  const done = saved ? items.filter((item) => saved.checklist.includes(item.id)).length : 0

  return (
    <>
      <SectionHeader
        eyebrow="Application prep"
        title="Your application checklist"
        action={
          items.length ? (
            <Badge variant={saved && done === items.length ? 'success' : 'violet'}>
              {saved ? `${done} of ${items.length} done` : `${items.length} detected`}
            </Badge>
          ) : undefined
        }
      />

      <HighlightCard className="space-y-1.5 p-4 xs:p-5">
        <p className="eyebrow">Detected on this page</p>
        <p className="display text-[20px] leading-tight" data-testid="checklist-summary">
          {items.length} item{items.length === 1 ? '' : 's'}
          {items.length ? ` · ${required} required` : ''}
        </p>
        <p className="text-muted-foreground text-[13px] leading-snug">
          From the posting and the application step that's visible now. Later steps appear only once you reach them, so
          re-analyze on each new step.
        </p>
        {saved && items.length > 0 && <ProgressLine progress={{ done, total: items.length }} className="pt-2" />}
      </HighlightCard>

      {error && (
        <p role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      )}

      {items.length ? (
        <Card className="divide-y px-4" data-testid="checklist-items">
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-3">
              {saved && (
                <TickBox
                  label={item.title}
                  checked={saved.checklist.includes(item.id)}
                  onChange={(checked) => tick(saved.id, item.id, checked)}
                  className="mt-[1.45rem]"
                />
              )}
              <InsightRow
                className="min-w-0 flex-1"
                icon={KIND_ICONS[item.kind]}
                tone={item.requirement === 'required' ? 'violet' : 'neutral'}
                title={item.title}
                subtitle={item.detail}
                pill={
                  <Badge variant={item.requirement === 'required' ? 'violet' : item.requirement === 'unknown' ? 'warning' : 'neutral'}>
                    {REQUIREMENT_LABELS[item.requirement]}
                  </Badge>
                }
              >
                <EvidenceList evidence={[item.evidence]} />
              </InsightRow>
            </div>
          ))}
        </Card>
      ) : (
        <StateMessage icon={<ClipboardList />} title="No application materials detected">
          This page doesn't list documents or questions. Open the application form and re-analyze.
        </StateMessage>
      )}

      {job.deadline.status !== 'not_found' && (
        <Card className="px-4">
          <InsightRow
            icon={<CalendarClock />}
            tone="warning"
            title={job.deadline.value ? `Apply by ${formatDate(job.deadline.value)}` : 'Deadline needs verification'}
            subtitle="Application deadline"
          >
            <EvidenceList evidence={job.deadline.evidence} method={job.deadline.method} />
          </InsightRow>
        </Card>
      )}

      {items.length > 0 &&
        (saved ? (
          <p className="text-muted-foreground text-center text-xs">
            Ticks are saved with this job.{' '}
            <button type="button" className="hover:text-foreground underline underline-offset-2" onClick={() => openSavedJob(saved.id)}>
              Open it in Saved
            </button>{' '}
            to add notes.
          </p>
        ) : (
          ready && (
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4" data-testid="checklist-save-prompt">
              <p className="text-muted-foreground min-w-0 flex-1 text-[13px] leading-snug">
                Save this job to tick items off as you prepare. Ticks stay in this browser.
              </p>
              <SaveJobButton job={job} onOpen={(record) => openSavedJob(record.id)} />
            </Card>
          )
        ))}
    </>
  )
}
