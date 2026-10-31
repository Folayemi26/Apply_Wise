import { CalendarClock, ClipboardCheck, ClipboardList, FileUp, Link2, PenLine, ShieldCheck, Video } from 'lucide-react'
import type { ReactNode } from 'react'
import { EvidenceList } from '@/components/Evidence'
import { InsightRow } from '@/components/InsightRow'
import { SectionHeader } from '@/components/SectionHeader'
import { StateMessage } from '@/components/StateMessage'
import { Badge } from '@/components/ui/badge'
import { Card, HighlightCard } from '@/components/ui/card'
import type { RequirementLevel } from '@/domain/job'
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
  optional: 'Optional',
  conditional: 'Conditional',
  unknown: 'Unclear',
}

export function ChecklistSection() {
  const job = useAppStore((s) => s.current.extraction)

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

  return (
    <>
      <SectionHeader
        eyebrow="Application prep"
        title="Your application checklist"
        action={items.length ? <Badge variant="violet">{items.length} detected</Badge> : undefined}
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
      </HighlightCard>

      {items.length ? (
        <Card className="divide-y px-4" data-testid="checklist-items">
          {items.map((item) => (
            <InsightRow
              key={item.id}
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

      <p className="text-muted-foreground text-center text-xs">Checking off items and adding notes isn't available yet.</p>
    </>
  )
}
