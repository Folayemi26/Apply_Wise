import { ArrowRight, BriefcaseBusiness, FileSearch, FileText, ListTodo, Loader2, RefreshCw, ScanSearch, ShieldCheck, Sparkles, Target } from 'lucide-react'
import { DetailRow, EvidenceList } from '@/components/Evidence'
import { SectionHeader } from '@/components/SectionHeader'
import { StateMessage } from '@/components/StateMessage'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, HighlightCard } from '@/components/ui/card'
import type { Evidence } from '@/domain/evidence'
import { ARRANGEMENT_LABELS, formatDate, formatSalary } from '@/lib/format'
import { env } from '@/lib/env'
import { relativeTime } from '@/lib/format'
import { composeBrief } from '@/lib/summaries'
import { runAiAnalysis } from '@/services/ai-analysis'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/state/use-app-store'

export function OverviewSection() {
  const job = useAppStore((s) => s.current.extraction)
  const showSection = useAppStore((s) => s.showSection)
  const ai = useAppStore((s) => s.current.ai)
  const aiMode = useAppStore((s) => s.settings.aiMode)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)

  if (!job) {
    return (
      <StateMessage icon={<ScanSearch />} title="No job analyzed yet">
        Open a job posting, then click the ApplyWise icon in your toolbar or press Scan current tab.
      </StateMessage>
    )
  }

  const brief = composeBrief(job)
  const aiResult = ai.status === 'done' && ai.contentHash === job.contentHash ? ai.result : null
  const aiSummary = aiResult?.summary ?? null
  const ruleRequired = job.qualifications.filter((q) => q.kind === 'required')
  // AI items only fill in when the rules found no labelled requirements section.
  const required = ruleRequired.length
    ? ruleRequired.map((q) => ({ id: q.id, text: q.text, evidence: q.evidence }))
    : (aiResult?.requiredQualifications ?? []).map((q, i) => ({ id: `ai-${i}`, text: q.text, evidence: q.evidence }))
  const requiredFromAi = !ruleRequired.length && required.length > 0
  const roleEvidence: Evidence[] = [
    job.location,
    job.workArrangement,
    job.employmentType,
    job.experience,
    job.salary,
    job.deadline,
    job.startDate,
    job.duration,
  ].flatMap((field) => field.evidence.slice(0, 1))

  // Split the brief around the job title so it can carry the Figma highlight.
  const [before, after] = brief.highlight && brief.text.includes(brief.highlight)
    ? [brief.text.slice(0, brief.text.indexOf(brief.highlight)), brief.text.slice(brief.text.indexOf(brief.highlight) + brief.highlight.length)]
    : [brief.text, null]

  return (
    <>
      <SectionHeader
        eyebrow="Job brief"
        title="What you need to know"
        action={
          aiSummary ? (
            <Badge variant="violet">
              <Sparkles /> AI summary
            </Badge>
          ) : (
            <Badge variant="violet">
              <FileText /> From the posting
            </Badge>
          )
        }
      />

      <HighlightCard className="flex gap-3.5 p-4 xs:p-5">
        <div aria-hidden className="bg-card text-violet flex size-10 shrink-0 items-center justify-center rounded-xl border">
          <FileSearch className="size-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {aiSummary ? (
            <>
              <p className="text-[14px] leading-relaxed xs:text-[15px]" data-testid="ai-summary">
                {aiSummary.text}
              </p>
              <EvidenceList evidence={aiSummary.evidence} method="ai" label="Verified quotes" />
            </>
          ) : (
            <>
          <p className="text-[14px] leading-relaxed xs:text-[15px]" data-testid="job-brief">
            {before}
            {after !== null && (
              <>
                <mark className="bg-card text-foreground rounded-md px-1.5 py-0.5 [box-decoration-break:clone]" data-testid="job-title">
                  {brief.highlight}
                </mark>
                {after}
              </>
            )}
          </p>
          <EvidenceList evidence={brief.evidence} label="Sources" />
            </>
          )}
          <AiStatusLine
            status={ai.contentHash === job.contentHash ? ai.status : 'idle'}
            error={ai.error}
            dropped={aiResult?.dropped ?? 0}
            analyzedAt={ai.analyzedAt}
            hasSummary={!!aiSummary}
            aiOn={aiMode === 'cloud'}
            onRefresh={() => void runAiAnalysis(job, { force: true })}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </div>
      </HighlightCard>

      <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <Target className="text-violet size-5" aria-hidden />
            <CardTitle>Core qualifications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {required.length ? (
              <ul className="space-y-2.5">
                {required.slice(0, 8).map((q) => (
                  <li key={q.id} className="flex gap-2.5 text-[13px] leading-snug">
                    <span aria-hidden className="bg-violet/60 mt-[7px] size-1.5 shrink-0 rounded-full" />
                    {q.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-[13px]">The posting has no clearly labelled requirements section.</p>
            )}
            {required.length > 8 && (
              <button type="button" className="text-violet text-[12px] font-semibold" onClick={() => showSection('eligibility')}>
                See all {required.length} in Eligibility
              </button>
            )}
            {requiredFromAi && (
              <p className="text-muted-foreground text-xs">
                Found by AI because the posting has no labelled requirements section. Each item is checked against the posting.
              </p>
            )}
            <EvidenceList
              evidence={required.slice(0, requiredFromAi ? 8 : 1).map((q) => q.evidence)}
              method={requiredFromAi ? 'ai' : undefined}
              label="Where this came from"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <BriefcaseBusiness className="text-violet size-5" aria-hidden />
            <CardTitle>Role details</CardTitle>
          </CardHeader>
          <CardContent className="pt-1">
            <dl className="divide-y">
              <DetailRow label="Location" field={job.location} format={(v) => v} />
              <DetailRow label="Workplace" field={job.workArrangement} format={(v) => ARRANGEMENT_LABELS[v]} />
              <DetailRow label="Employment" field={job.employmentType} format={(v) => v} />
              <DetailRow
                label="Experience"
                field={job.experience}
                format={(v) => `${v.minYears}+ years${v.kind === 'preferred' ? ' (preferred)' : ''}`}
              />
              <DetailRow label="Salary" field={job.salary} format={formatSalary} />
              <DetailRow label="Deadline" field={job.deadline} format={formatDate} />
              <DetailRow label="Start date" field={job.startDate} format={(v) => v} />
              <DetailRow label="Duration" field={job.duration} format={(v) => v} />
            </dl>
            <div className="pt-2">
              <EvidenceList evidence={roleEvidence} label="Sources" />
            </div>
          </CardContent>
        </Card>
      </div>

      {job.responsibilities.length > 0 && (
        <Card>
          <CardHeader>
            <ListTodo className="text-violet size-5" aria-hidden />
            <CardTitle>Responsibilities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-2.5">
              {job.responsibilities.slice(0, 12).map((item, i) => (
                <li key={`${i}-${item.text}`} className="flex gap-2.5 text-[13px] leading-snug">
                  <span aria-hidden className="bg-muted-foreground/50 mt-[7px] size-1.5 shrink-0 rounded-full" />
                  {item.text}
                </li>
              ))}
            </ul>
            <EvidenceList evidence={job.responsibilities.slice(0, 1)} label="Where this came from" />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <FileSearch className="text-violet size-5" aria-hidden />
          <CardTitle>Extraction report</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-[13px]">
          <p className="text-muted-foreground">Description read from: {job.descriptionLocation}</p>
          {job.missing.length ? (
            <div className="space-y-2">
              <p>Not found on this page:</p>
              <ul className="flex flex-wrap gap-1.5" data-testid="missing-fields">
                {job.missing.map((item) => (
                  <li key={item}>
                    <Badge variant="warning">{item}</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground text-xs">
                Check the employer's site or ask the recruiter. ApplyWise only reports what the page states.
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">All core details were found on this page.</p>
          )}
        </CardContent>
      </Card>

      <button
        type="button"
        onClick={() => showSection('eligibility')}
        className="bg-card hover:border-highlight-border focus-visible:ring-ring/50 flex w-full items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors outline-none focus-visible:ring-[3px]"
      >
        <span aria-hidden className="bg-violet-soft text-violet flex size-10 items-center justify-center rounded-xl">
          <ShieldCheck className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-xs">Next up</span>
          <span className="block text-[14px] font-semibold">Review eligibility &amp; sponsorship</span>
        </span>
        <ArrowRight className="size-5 shrink-0" aria-hidden />
      </button>
    </>
  )
}

interface AiStatusLineProps {
  status: 'idle' | 'running' | 'done' | 'error'
  error: string | null
  dropped: number
  analyzedAt: string | null
  hasSummary: boolean
  aiOn: boolean
  onRefresh: () => void
  onOpenSettings: () => void
}

/** One line under the brief: AI progress, result details, or how to turn AI on. */
function AiStatusLine({ status, error, dropped, analyzedAt, hasSummary, aiOn, onRefresh, onOpenSettings }: AiStatusLineProps) {
  if (!env.backendConfigured) return null
  if (!aiOn) {
    return (
      <p className="text-muted-foreground text-xs leading-snug">
        Built by ApplyWise rules. For an AI summary,{' '}
        <button type="button" className="text-violet font-semibold" onClick={onOpenSettings}>
          turn on AI analysis
        </button>{' '}
        (sends the posting text only).
      </p>
    )
  }
  if (status === 'running') {
    return (
      <p role="status" className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Generating AI summary…
      </p>
    )
  }
  if (status === 'error') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-destructive">{error ?? 'AI analysis failed.'}</span>
        <Button size="sm" variant="soft" className="h-7" onClick={onRefresh}>
          <RefreshCw /> Retry
        </Button>
      </div>
    )
  }
  if (status !== 'done') return null
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-testid="ai-status">
      <span>
        {hasSummary ? 'Every claim is checked against the posting.' : 'The AI summary could not be verified, so the rule-built brief is shown.'}
        {dropped > 0 && ` ${dropped} unverified claim${dropped === 1 ? '' : 's'} removed.`}
        {analyzedAt && ` Analyzed ${relativeTime(analyzedAt)}.`}
      </span>
      <Button size="sm" variant="link" className="h-6 px-0" onClick={onRefresh}>
        <RefreshCw /> Refresh analysis
      </Button>
    </div>
  )
}
