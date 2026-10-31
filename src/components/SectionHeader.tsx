import type { ReactNode } from 'react'

/** Eyebrow + large light title, with an optional pill or action on the right. */
export function SectionHeader({ eyebrow, title, action }: { eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="display text-[24px] leading-[1.15] xs:text-[28px]">{title}</h2>
      </div>
      {action && <div className="shrink-0 pt-4">{action}</div>}
    </div>
  )
}
