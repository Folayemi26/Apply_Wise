import { cn } from '@/lib/utils'

const SIZES = {
  sm: 'size-9 rounded-lg text-sm',
  md: 'size-11 rounded-xl text-base',
  lg: 'size-14 rounded-2xl text-xl',
} as const

/** Company initial on a navy tile. Uses the company name, falling back to the job title. */
export function CompanyTile({
  name,
  size = 'md',
  className,
}: {
  name: string | null | undefined
  size?: keyof typeof SIZES
  className?: string
}) {
  const initial = name?.trim().match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? '?'
  return (
    <div
      aria-hidden
      className={cn(
        'bg-primary text-primary-foreground dark:border-border flex shrink-0 items-center justify-center font-bold dark:border',
        SIZES[size],
        className,
      )}
    >
      {initial}
    </div>
  )
}
