import { ChevronDown, History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useSavedJobs } from '@/hooks/use-saved-jobs'
import { describeChanges, type JobChange, MAX_QUOTES, pageVersion } from '@/lib/job-changes'
import { useAppStore } from '@/state/use-app-store'

function Quotes({ label, quotes, tone }: { label: string; quotes: string[]; tone: 'before' | 'after' }) {
  if (!quotes.length) return null
  const shown = quotes.slice(0, MAX_QUOTES)
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{label}</p>
      {shown.map((quote) => (
        <blockquote
          key={quote}
          className={
            tone === 'before'
              ? 'bg-secondary text-muted-foreground border-border rounded-r-lg border-l-[3px] px-3 py-2 text-[13px] leading-snug'
              : 'bg-highlight border-violet/70 text-foreground/90 rounded-r-lg border-l-[3px] px-3 py-2 text-[13px] leading-snug'
          }
        >
          {quote.length > 280 ? `${quote.slice(0, 279)}…` : quote}
        </blockquote>
      ))}
      {quotes.length > shown.length && <p className="text-muted-foreground text-xs">and {quotes.length - shown.length} more</p>}
    </div>
  )
}

function ChangeItem({ change }: { change: JobChange }) {
  return (
    <li className="space-y-2 py-3" data-testid="page-change">
      <div>
        <p className="text-[13px] font-semibold">{change.title}</p>
        {change.detail && <p className="text-[13px]">{change.detail}</p>}
      </div>
      <Quotes label="Saved copy" quotes={change.before} tone="before" />
      <Quotes label="Page now" quotes={change.after} tone="after" />
    </li>
  )
}

/**
 * When the scanned page is a saved job and it has changed since it was saved, says what changed
 * and lets the user update the saved copy or keep the old one. Shown on every tab.
 */
export function PageChanges() {
  const current = useAppStore((s) => (s.current.status === 'ready' ? s.current.extraction : null))
  const { savedFor, updateCopy, keepCopy, error } = useSavedJobs()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const saved = savedFor(current?.canonicalUrl)

  const changes = useMemo(() => (saved && current ? describeChanges(saved.job, current) : []), [saved, current])
  const version = useMemo(() => (current ? pageVersion(current) : null), [current])

  if (!saved || !current || !version || !changes.length || saved.keptVersion === version) {
    return notice ? (
      <p role="status" className="text-success text-[13px] font-medium" data-testid="page-changes-done">
        {notice}
      </p>
    ) : null
  }

  const act = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      if (await action()) setNotice(done)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="border-violet/40 space-y-3 p-4" data-testid="page-changes">
      <div className="flex items-start gap-3">
        <div aria-hidden className="bg-violet-soft text-violet flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]">
          <History />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[14px] leading-snug font-semibold">This posting changed since you saved it</p>
          <p className="text-muted-foreground text-[13px] leading-snug">
            {changes.length} change{changes.length === 1 ? '' : 's'}: {changes.slice(0, 2).map((c) => c.title).join('; ')}
            {changes.length > 2 ? '; …' : ''}
          </p>
        </div>
      </div>

      <Button variant="link" size="sm" className="h-7 px-0" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <ChevronDown className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
        {open ? 'Hide changes' : 'Show what changed'}
      </Button>

      {open && (
        <ul className="divide-y border-y" data-testid="page-change-list">
          {changes.map((change) => (
            <ChangeItem key={change.id} change={change} />
          ))}
        </ul>
      )}

      <p className="text-muted-foreground text-xs leading-snug">
        Updating replaces the saved details with the page as it is now. Your status, notes, ticks, resume, and any deadline
        you entered stay.
      </p>
      {error && (
        <p role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={() => act(() => updateCopy(saved.id, current), 'Saved copy updated.')}>
          Update saved copy
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => keepCopy(saved.id, version), 'Kept the saved copy.')}>
          Keep the old one
        </Button>
      </div>
    </Card>
  )
}
