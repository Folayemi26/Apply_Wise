import {
  ArrowRight,
  CalendarClock,
  CircleAlert,
  Globe,
  ListChecks,
  Moon,
  MoreHorizontal,
  PanelRight,
  RefreshCw,
  ScanSearch,
  Settings,
  Sun,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { AuthorizationBadge } from '@/components/AuthorizationBadge'
import { CompanyTile } from '@/components/CompanyTile'
import { ConsentGate } from '@/components/ConsentGate'
import { InsightRow, type InsightTone } from '@/components/InsightRow'
import { LogoLockup } from '@/components/Logo'
import { ProgressRing } from '@/components/ProgressRing'
import { SaveJobButton } from '@/components/SaveJobButton'
import { Skeleton, StateMessage } from '@/components/StateMessage'
import { Button } from '@/components/ui/button'
import { HighlightCard } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { JobExtraction } from '@/domain/job'
import type { SectionId } from '@/domain/settings'
import { useApplyTheme, useResolvedTheme } from '@/hooks/use-theme'
import { relativeTime } from '@/lib/format'
import { detailsFound, type Insight, popupInsights } from '@/lib/summaries'
import { scanTab } from '@/services/scan'
import { getActiveTab, isScannableUrl } from '@/services/tabs'
import { appStore } from '@/state/app-store'
import { useAppStore, useHasHydrated } from '@/state/use-app-store'

const INSIGHT_ICONS: Record<Insight['kind'], ReactNode> = {
  requirements: <ListChecks />,
  deadline: <CalendarClock />,
  verify: <CircleAlert />,
}

function insightTone(insight: Insight): InsightTone {
  if (insight.status === 'needs_verification') return 'warning'
  if (insight.status === 'not_found') return 'neutral'
  return 'violet'
}

function JobPreview({ job, updatedAt }: { job: JobExtraction; updatedAt: string | null }) {
  const completeness = detailsFound(job)
  const eyebrow = [job.company.value, job.location.value].filter(Boolean).join(' · ')
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3.5">
        <CompanyTile name={job.company.value ?? job.title.value} size="lg" />
        <div className="min-w-0 space-y-1.5">
          {eyebrow && <p className="eyebrow truncate">{eyebrow}</p>}
          <h1 className="display line-clamp-2 text-[22px] leading-[1.15]" data-testid="popup-job-title">
            {job.title.value ?? 'Untitled job'}
          </h1>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <AuthorizationBadge job={job} />
        {updatedAt && (
          <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
            <ScanSearch className="size-3.5" aria-hidden /> Analyzed {relativeTime(updatedAt)}
          </span>
        )}
      </div>

      <HighlightCard className="flex items-center gap-4 p-4">
        <ProgressRing
          value={completeness.found}
          max={completeness.total}
          size={72}
          strokeWidth={6}
          label={`Posting completeness: ${completeness.found} of ${completeness.total} core job details found`}
        >
          <span className="text-[18px] font-bold">
            {completeness.found}/{completeness.total}
          </span>
          <span className="text-muted-foreground mt-1 text-[10px]">details</span>
        </ProgressRing>
        <div className="min-w-0 space-y-1">
          <p className="eyebrow">Posting completeness</p>
          <p className="display text-[17px] leading-snug">
            {completeness.found} core job details identified
          </p>
          <p className="text-muted-foreground text-xs leading-snug">
            How much the posting states, not your eligibility.
          </p>
        </div>
      </HighlightCard>

      <div className="divide-y" data-testid="popup-insights">
        {popupInsights(job).map((insight) => (
          <InsightRow
            key={insight.kind}
            icon={INSIGHT_ICONS[insight.kind]}
            tone={insightTone(insight)}
            title={insight.title}
            subtitle={insight.text}
          />
        ))}
      </div>
    </div>
  )
}

function PreviewSkeleton() {
  return (
    <div role="status" aria-label="Reading this job posting" className="space-y-4">
      <div className="flex items-center gap-3.5">
        <Skeleton className="size-14 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-6 w-48" />
        </div>
      </div>
      <Skeleton className="h-6 w-40 rounded-full" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-9 rounded-xl" />
            <div className="flex-1 space-y-1.5 pt-1">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-3 w-52" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Reading this job posting…</span>
    </div>
  )
}

export function Popup() {
  useApplyTheme()
  const hydrated = useHasHydrated()
  const accepted = useAppStore((s) => s.consent.pageAnalysisAcceptedAt !== null)
  const scanOnOpen = useAppStore((s) => s.settings.scanOnPopupOpen)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const current = useAppStore((s) => s.current)
  const [tab, setTab] = useState<chrome.tabs.Tab | null>(null)
  const autoScanned = useRef(false)

  useEffect(() => {
    void getActiveTab().then((active) => setTab(active ?? null))
  }, [])

  // Clicking the toolbar icon is the user's request to analyze this page.
  useEffect(() => {
    if (!hydrated || !accepted || !scanOnOpen || !tab || autoScanned.current) return
    autoScanned.current = true
    if (isScannableUrl(tab.url)) void scanTab(tab)
  }, [hydrated, accepted, scanOnOpen, tab])

  const isDark = useResolvedTheme() === 'dark'

  // chrome.sidePanel.open must run synchronously inside the click handler to
  // keep the user gesture, so nothing is awaited before it.
  function openSidePanel(view: { section?: SectionId; settings?: boolean; savedJobId?: string } = {}) {
    const { showSection, setSettingsOpen, openSavedJob } = appStore.getState()
    if (view.savedJobId) openSavedJob(view.savedJobId)
    else if (view.section) showSection(view.section)
    setSettingsOpen(!!view.settings)
    if (tab?.windowId === undefined) return
    void chrome.sidePanel.open({ windowId: tab.windowId }).then(() => window.close())
  }

  const isThisTab = current.tabId === tab?.id
  const job = isThisTab ? current.extraction : null
  const scanning = isThisTab && current.status === 'scanning'
  const failure = isThisTab && current.status === 'failed' ? current.failure : null
  const unsupported = tab !== null && !isScannableUrl(tab.url)

  let body: ReactNode
  if (!hydrated) body = <PreviewSkeleton />
  else if (!accepted) body = <ConsentGate compact />
  else if (unsupported)
    body = (
      <StateMessage icon={<Globe />} title="This page can't be analyzed">
        Open a job posting on a regular website, for example Greenhouse, Lever, or Ashby.
      </StateMessage>
    )
  else if (scanning && !job) body = <PreviewSkeleton />
  else if (job) body = <JobPreview job={job} updatedAt={current.updatedAt} />
  else if (failure)
    body = (
      <StateMessage
        icon={<ScanSearch />}
        tone={failure.reason === 'error' ? 'error' : 'neutral'}
        title={failure.reason === 'not_a_job' ? 'No job posting found' : "Couldn't read this page"}
      >
        {failure.message}
      </StateMessage>
    )
  else
    body = (
      <StateMessage icon={<ScanSearch />} title="Ready when you are">
        Analyze this page to see what the employer requires.
      </StateMessage>
    )

  const showFooter = hydrated && accepted && !unsupported

  return (
    <div className="bg-background w-[380px]">
      <header className="flex items-center gap-2 border-b px-5 py-3.5">
        {/* The job title is the heading when a job is shown; otherwise the app name is. */}
        <LogoLockup size={30} heading={!job} />
        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
          >
            {isDark ? <Sun /> : <Moon />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More options">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openSidePanel()}>
                <PanelRight /> Open side panel
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openSidePanel({ settings: true })}>
                <Settings /> Settings
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <main className="px-5 py-5">{body}</main>

      {showFooter && (
        <footer className="space-y-2 border-t px-5 pt-4 pb-3">
          <Button size="xl" className="w-full" onClick={() => openSidePanel({ section: 'overview' })}>
            View full analysis <ArrowRight />
          </Button>
          <div className="flex items-center justify-center gap-2">
            {job && !scanning && (
              <SaveJobButton job={job} onOpen={(saved) => openSidePanel({ savedJobId: saved.id })} />
            )}
            <Button variant="link" size="sm" disabled={!tab || scanning} onClick={() => tab && void scanTab(tab)}>
              <RefreshCw className={scanning ? 'animate-spin' : undefined} /> Re-analyze page
            </Button>
          </div>
        </footer>
      )}
    </div>
  )
}
