import { useEffect, useState } from 'react'
import type { ChecklistProgress } from '@/lib/tracker'
import { cn } from '@/lib/utils'

/**
 * A checkbox for one checklist item. It shows the new state at once, then follows the saved
 * record; if saving fails (`onChange` resolves to null) it goes back. The label names the item.
 */
export function TickBox({
  label,
  checked,
  onChange,
  className,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => Promise<unknown>
  className?: string
}) {
  const [shown, setShown] = useState(checked)
  useEffect(() => setShown(checked), [checked])

  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={shown}
      onChange={async (event) => {
        const next = event.target.checked
        setShown(next)
        if ((await onChange(next)) == null) setShown(checked)
      }}
      className={cn(
        'accent-violet focus-visible:ring-ring/50 size-[18px] shrink-0 cursor-pointer rounded outline-none focus-visible:ring-[3px]',
        className,
      )}
      data-testid="checklist-tick"
    />
  )
}

/** "3 of 9 done" with a thin bar. */
export function ProgressLine({ progress, className }: { progress: ChecklistProgress; className?: string }) {
  const { done, total } = progress
  const percent = total ? Math.round((done / total) * 100) : 0
  return (
    <div className={cn('space-y-1.5', className)}>
      <p className="text-[13px] font-semibold" data-testid="checklist-progress">
        {done} of {total} done
      </p>
      <div
        role="progressbar"
        aria-label="Checklist progress"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="bg-secondary h-1.5 overflow-hidden rounded-full"
      >
        <div
          className={cn('h-full rounded-full transition-[width]', total > 0 && done === total ? 'bg-success' : 'bg-violet')}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
