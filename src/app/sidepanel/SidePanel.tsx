import { ClipboardCheck, FileText, LayoutGrid, MoreHorizontal, Settings, ShieldCheck, BriefcaseBusiness, X, ExternalLink, UserRound } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { CompanyTile } from '@/components/CompanyTile'
import { ConsentGate } from '@/components/ConsentGate'
import { LogoLockup } from '@/components/Logo'
import { SaveJobButton } from '@/components/SaveJobButton'
import { LoadingState } from '@/components/StateMessage'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { JobExtraction } from '@/domain/job'
import { type SectionId, SectionIdSchema } from '@/domain/settings'
import { useAiAnalysis } from '@/hooks/use-ai-analysis'
import { useApplyTheme } from '@/hooks/use-theme'
import { checklistItems } from '@/lib/summaries'
import { openWebUrl } from '@/services/tabs'
import { useAppStore, useHasHydrated } from '@/state/use-app-store'
import { PageChanges } from './PageChanges'
import { ProfileView } from './ProfileView'
import { ScanBar } from './ScanBar'
import { ChecklistSection } from './sections/ChecklistSection'
import { EligibilitySection } from './sections/EligibilitySection'
import { OverviewSection } from './sections/OverviewSection'
import { ResumeSection } from './sections/ResumeSection'
import { SavedJobsSection } from './sections/SavedJobsSection'
import { SettingsView } from './SettingsView'

const SECTIONS: { id: SectionId; label: string; icon: ReactNode; content: () => ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <BriefcaseBusiness />, content: () => <OverviewSection /> },
  { id: 'eligibility', label: 'Eligibility', icon: <ShieldCheck />, content: () => <EligibilitySection /> },
  { id: 'resume', label: 'Resume', icon: <FileText />, content: () => <ResumeSection /> },
  { id: 'checklist', label: 'Checklist', icon: <ClipboardCheck />, content: () => <ChecklistSection /> },
  { id: 'saved', label: 'Saved', icon: <LayoutGrid />, content: () => <SavedJobsSection /> },
]

function JobChip({ job, action, className }: { job: JobExtraction; action?: ReactNode; className?: string }) {
  const meta = [job.company.value, job.location.value].filter(Boolean).join(' · ')
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${className ?? ''}`} data-testid="job-chip">
      <CompanyTile name={job.company.value ?? job.title.value} size="sm" />
      <div className="min-w-0 leading-tight">
        <p className="truncate text-[13px] font-semibold">{job.title.value ?? 'Untitled job'}</p>
        {meta && <p className="text-muted-foreground truncate text-[11px]">{meta}</p>}
      </div>
      {action && <div className="ml-auto shrink-0 pl-1">{action}</div>}
    </div>
  )
}

export function SidePanel() {
  useApplyTheme()
  useAiAnalysis()
  const hydrated = useHasHydrated()
  const accepted = useAppStore((s) => s.consent.pageAnalysisAcceptedAt !== null)
  const section = useAppStore((s) => s.ui.section)
  const settingsOpen = useAppStore((s) => s.ui.settingsOpen)
  const showSection = useAppStore((s) => s.showSection)
  const setSettingsOpen = useAppStore((s) => s.setSettingsOpen)
  const profileOpen = useAppStore((s) => s.ui.profileOpen)
  const setProfileOpen = useAppStore((s) => s.setProfileOpen)
  const job = useAppStore((s) => s.current.extraction)
  const ready = useAppStore((s) => s.current.status === 'ready')
  const openSavedJob = useAppStore((s) => s.openSavedJob)
  // Keyboard focus: opening Settings or Profile moves it to that view's title
  // (not back to the menu button); Back returns it to the menu button.
  const menuButton = useRef<HTMLButtonElement>(null)
  const openingView = useRef(false)
  const openView = (open: (value: boolean) => void) => {
    openingView.current = true
    open(true)
  }
  const closeView = (close: (value: boolean) => void) => {
    close(false)
    menuButton.current?.focus()
  }

  if (!hydrated) return <LoadingState label="Loading ApplyWise" />

  const checklistCount = job ? checklistItems(job).length : 0
  const saveAction = job && ready && accepted ? <SaveJobButton job={job} onOpen={(saved) => openSavedJob(saved.id)} /> : undefined

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <header className="border-b">
        <div className="flex items-center gap-3 px-4 py-3 xs:px-5">
          <LogoLockup size={30} heading />
          {job && <JobChip job={job} action={saveAction} className="ml-auto hidden max-w-[26rem] xs:flex" />}
          <div className={`flex items-center gap-0.5 ${job ? 'xs:ml-2 ml-auto' : 'ml-auto'}`}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button ref={menuButton} variant="ghost" size="icon-sm" aria-label="More options">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                onCloseAutoFocus={(event) => {
                  if (!openingView.current) return
                  // The menu keeps focus until it has closed, so the new view's title is focused here.
                  event.preventDefault()
                  openingView.current = false
                  document.querySelector<HTMLElement>('[data-view-title]')?.focus()
                }}
              >
                <DropdownMenuItem onSelect={() => openView(setProfileOpen)}>
                  <UserRound /> Your profile
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openView(setSettingsOpen)}>
                  <Settings /> Settings
                </DropdownMenuItem>
                {job && (
                  <DropdownMenuItem onSelect={() => openWebUrl(job.canonicalUrl)}>
                    <ExternalLink /> Open posting
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="ghost" size="icon-sm" aria-label="Close side panel" onClick={() => window.close()}>
              <X />
            </Button>
          </div>
        </div>
        {job && <JobChip job={job} action={saveAction} className="border-t px-4 py-2.5 xs:hidden" />}
      </header>

      {settingsOpen ? (
        <main className="px-4 py-5 xs:px-6">
          <SettingsView onBack={() => closeView(setSettingsOpen)} />
        </main>
      ) : profileOpen ? (
        <main className="px-4 py-5 xs:px-6">
          <ProfileView onBack={() => closeView(setProfileOpen)} />
        </main>
      ) : !accepted ? (
        <main className="px-4 py-5 xs:px-6">
          <ConsentGate />
        </main>
      ) : (
        <main>
          <Tabs value={section} onValueChange={(value) => showSection(SectionIdSchema.parse(value))}>
            <TabsList aria-label="ApplyWise sections" className="px-1 xs:px-3">
              {SECTIONS.map(({ id, label, icon }) => (
                <TabsTrigger key={id} value={id} className="flex-col gap-1 text-[11px] xs:flex-row xs:gap-1.5 xs:text-[13px]">
                  {icon}
                  <span className="inline-flex items-center gap-1">
                    {label}
                    {id === 'checklist' && checklistCount > 0 && (
                      <span
                        aria-label={`${checklistCount} items`}
                        className="bg-violet-soft text-violet inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-4 font-bold"
                      >
                        {checklistCount}
                      </span>
                    )}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="space-y-5 px-4 py-5 xs:px-6 xs:py-6">
              <ScanBar />
              <PageChanges />
              {SECTIONS.map(({ id, content }) => (
                <TabsContent key={id} value={id} className="space-y-4">
                  {content()}
                </TabsContent>
              ))}
            </div>
          </Tabs>
        </main>
      )}
    </div>
  )
}
