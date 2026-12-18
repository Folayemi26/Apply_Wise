import { useId } from 'react'
import { cn } from '@/lib/utils'

/** ApplyWise mark: navy tile with violet-to-mint gradient strokes. */
/** The ApplyWise mark. `decorative` hides it from screen readers when the name is shown beside it. */
export function Logo({ size = 32, className, decorative = false }: { size?: number; className?: string; decorative?: boolean }) {
  const id = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': 'ApplyWise' })}
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-stroke`} x1="6" y1="24" x2="26" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9C84FF" />
          <stop offset="0.6" stopColor="#C9B8FF" />
          <stop offset="1" stopColor="#7FE3C4" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8.5" fill="#15173A" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8" fill="none" stroke="white" strokeOpacity="0.08" />
      <g stroke={`url(#${id}-stroke)`} strokeWidth="3.4" strokeLinecap="round" fill="none">
        <path d="M8.5 22.5 12.8 10.5" />
        <path d="M14.2 22.5 18.5 10.5" />
      </g>
      <path d="M20.6 17.4c1.1-2.4 2.4-3.6 4-4" stroke="#7FE3C4" strokeWidth="3.4" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/** The logo and name. `heading` makes the name the page's top-level heading. */
export function LogoLockup({ size = 32, heading = false }: { size?: number; heading?: boolean }) {
  const Name = heading ? 'h1' : 'span'
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Logo size={size} decorative />
      <Name className="truncate text-[17px] font-bold tracking-[-0.01em]">ApplyWise</Name>
    </div>
  )
}
