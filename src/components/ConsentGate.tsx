import { Check, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { HighlightCard } from '@/components/ui/card'
import { env } from '@/lib/env'
import { openPrivacyPolicy } from '@/services/tabs'
import { useAppStore } from '@/state/use-app-store'

/** Read at render time, so the wording always matches the build's configuration. */
const points = () => [
  'ApplyWise reads a job page only when you open it on that page or press Re-analyze.',
  'It reads visible job text and form labels, never what you typed into forms, passwords, or ID numbers.',
  'Your profile, resumes, and saved jobs are stored only in this browser, and resume analysis runs here too.',
  env.backendConfigured
    ? 'AI is off by default. If you turn it on, job analysis sends the posting text, and resume feedback sends only what you preview and confirm.'
    : 'Nothing is sent anywhere: this version works entirely in your browser.',
  'Results are informational, not legal or immigration advice.',
]

/** First-run privacy notice. Nothing is scanned until the user accepts. */
export function ConsentGate({ compact = false }: { compact?: boolean }) {
  const accept = useAppStore((s) => s.acceptPageAnalysis)

  return (
    <HighlightCard className="space-y-4 p-5">
      <div className="flex items-center gap-3">
        <div aria-hidden className="bg-card text-violet flex size-10 items-center justify-center rounded-xl border">
          <ShieldCheck className="size-5" />
        </div>
        <div className="space-y-1">
          <p className="eyebrow">Privacy first</p>
          <h2 id="consent-title" className="display text-[20px] leading-tight">
            Before you start
          </h2>
        </div>
      </div>
      <ul className={compact ? 'space-y-2 text-[12.5px]' : 'space-y-2.5 text-[13px]'}>
        {points().map((point) => (
          <li key={point} className="text-muted-foreground flex gap-2.5 leading-snug">
            <Check className="text-violet mt-0.5 size-3.5 shrink-0" aria-hidden />
            {point}
          </li>
        ))}
      </ul>
      <Button size="lg" className="w-full" onClick={accept}>
        I understand, continue
      </Button>
      <p className="text-muted-foreground text-center text-[12px]">
        Details in the{' '}
        <button type="button" className="text-violet font-medium underline underline-offset-2" onClick={openPrivacyPolicy}>
          privacy policy
        </button>
        .
      </p>
    </HighlightCard>
  )
}
