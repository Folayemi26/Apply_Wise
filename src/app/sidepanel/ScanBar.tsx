import { Info, KeyRound, Loader2, RefreshCw, ScanSearch } from 'lucide-react'
import { useState } from 'react'
import { StateMessage } from '@/components/StateMessage'
import { Button } from '@/components/ui/button'
import { useScanLifecycle } from '@/hooks/use-scan'
import { relativeTime } from '@/lib/format'
import { requestPlatformAccess, supportedPlatformFor } from '@/services/permissions'
import { useAppStore } from '@/state/use-app-store'

const PLATFORM_NAMES = {
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  workday: 'Workday (partial support)',
  linkedin: 'LinkedIn (partial support)',
  generic: 'Company site',
} as const

/** Scan status, re-analyze control, and recovery actions shown above every section. */
export function ScanBar() {
  const scan = useScanLifecycle()
  const current = useAppStore((s) => s.current)
  const [busy, setBusy] = useState(false)

  const rescan = async () => {
    setBusy(true)
    try {
      await scan()
    } finally {
      setBusy(false)
    }
  }

  const scanning = busy || current.status === 'scanning'
  const platform = supportedPlatformFor(current.url)

  if (current.status === 'idle') {
    return (
      <Button variant="outline" size="lg" className="w-full" onClick={rescan} disabled={scanning}>
        {scanning ? <Loader2 className="animate-spin" /> : <ScanSearch />} Scan current tab
      </Button>
    )
  }

  if (current.status === 'failed' && current.failure) {
    return (
      <StateMessage
        tone={current.failure.reason === 'error' ? 'error' : 'neutral'}
        icon={<Info />}
        title={current.failure.reason === 'not_a_job' ? 'No job posting found' : "Couldn't scan this page"}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="outline" onClick={rescan} disabled={scanning}>
              {scanning ? <Loader2 className="animate-spin" /> : <RefreshCw />} Try again
            </Button>
            {current.failure.reason === 'no_access' && platform && (
              <Button
                size="sm"
                variant="soft"
                onClick={async () => {
                  if (await requestPlatformAccess(platform.origins)) await rescan()
                }}
              >
                <KeyRound /> Always allow on {platform.label}
              </Button>
            )}
          </div>
        }
      >
        {current.failure.message}
      </StateMessage>
    )
  }

  return (
    <div className="space-y-3">
      <div className="text-muted-foreground flex items-center gap-2 text-xs" aria-live="polite">
        {scanning ? (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> Reading the page…
          </span>
        ) : (
          <span className="truncate">
            {current.extraction ? PLATFORM_NAMES[current.extraction.platform] : 'Page'}
            {current.updatedAt && ` · analyzed ${relativeTime(current.updatedAt)}`}
          </span>
        )}
        <Button size="sm" variant="link" className="ml-auto h-7 px-1" onClick={rescan} disabled={scanning}>
          <RefreshCw /> Re-analyze page
        </Button>
      </div>
      {current.staleUrl && !scanning && (
        <div
          role="status"
          className="bg-highlight border-highlight-border flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13px]"
        >
          <Info className="text-violet size-4 shrink-0" aria-hidden />
          <span className="flex-1 leading-snug">
            This tab moved to a new page, such as the next application step. Re-analyze to update.
          </span>
          <Button size="sm" variant="soft" onClick={rescan}>
            Re-analyze
          </Button>
        </div>
      )}
      {current.extraction && !current.extraction.ready && (
        <p className="text-warning text-xs">The page was still loading when it was scanned, so some details may be missing.</p>
      )}
    </div>
  )
}
