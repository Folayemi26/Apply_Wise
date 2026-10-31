import { AlertCircle, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface StateMessageProps {
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
  tone?: 'neutral' | 'error'
  className?: string
}

/** Shared empty, unsupported, and error state, styled like the Figma cards. */
export function StateMessage({ icon, title, children, action, tone = 'neutral', className }: StateMessageProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : undefined}
      className={cn(
        'bg-card flex flex-col items-center gap-3 rounded-2xl border px-5 py-8 text-center',
        tone === 'error' && 'border-destructive/30',
        className,
      )}
    >
      <div
        aria-hidden
        className={cn(
          'bg-violet-soft text-violet flex size-11 items-center justify-center rounded-xl [&_svg]:size-5',
          tone === 'error' && 'bg-destructive-soft text-destructive',
        )}
      >
        {icon ?? (tone === 'error' ? <AlertCircle /> : null)}
      </div>
      <div className="space-y-1.5">
        <p className="text-[15px] font-semibold">{title}</p>
        {children && <div className="text-muted-foreground mx-auto max-w-xs text-[13px] leading-relaxed">{children}</div>}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  )
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div role="status" className="text-muted-foreground flex items-center justify-center gap-2 py-8 text-sm">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </div>
  )
}

/** Placeholder block for skeleton loaders. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('bg-secondary animate-pulse rounded-md', className)} />
}
