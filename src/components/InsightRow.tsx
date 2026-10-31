import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type InsightTone = 'success' | 'warning' | 'violet' | 'neutral'

const TONES: Record<InsightTone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  violet: 'bg-violet-soft text-violet',
  neutral: 'bg-secondary text-muted-foreground',
}

/** Icon tile, title, subtitle, and an optional status pill on the right. */
export function InsightRow({
  icon,
  tone = 'neutral',
  title,
  subtitle,
  pill,
  children,
  className,
}: {
  icon: ReactNode
  tone?: InsightTone
  title: ReactNode
  subtitle?: ReactNode
  pill?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start gap-3 py-3.5', className)}>
      <div
        aria-hidden
        className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl [&_svg]:size-[18px]', TONES[tone])}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[14px] leading-snug font-semibold">{title}</p>
          {pill && <div className="shrink-0">{pill}</div>}
        </div>
        {subtitle && <div className="text-muted-foreground text-[13px] leading-snug break-words">{subtitle}</div>}
        {children}
      </div>
    </div>
  )
}
