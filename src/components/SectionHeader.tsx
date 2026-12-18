import { type ReactNode, useEffect, useRef } from 'react'

/**
 * Eyebrow + large light title, with an optional pill or action on the right.
 * `focusOnMount` moves keyboard focus to the title when a view opens, so screen
 * readers announce the new view.
 */
export function SectionHeader({
  eyebrow,
  title,
  action,
  focusOnMount = false,
}: {
  eyebrow: string
  title: string
  action?: ReactNode
  focusOnMount?: boolean
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusOnMount) heading.current?.focus()
  }, [focusOnMount])
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-2">
        <p className="eyebrow">{eyebrow}</p>
        <h2
          ref={heading}
          tabIndex={focusOnMount ? -1 : undefined}
          data-view-title={focusOnMount || undefined}
          className="display text-[24px] leading-[1.15] outline-none xs:text-[28px]"
        >
          {title}
        </h2>
      </div>
      {action && <div className="shrink-0 pt-4">{action}</div>}
    </div>
  )
}
