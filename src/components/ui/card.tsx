import type * as React from 'react'
import { cn } from '@/lib/utils'

function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card" className={cn('bg-card text-card-foreground rounded-2xl border', className)} {...props} />
}

/** Lavender card used for the job brief, eligibility, and readiness panels. */
function HighlightCard({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="highlight-card"
      className={cn('bg-highlight border-highlight-border text-card-foreground rounded-2xl border', className)}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('flex flex-wrap items-center gap-x-2.5 gap-y-1 px-5 pt-5', className)} {...props} />
}

function CardTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  return <h3 data-slot="card-title" className={cn('text-[15px] leading-tight font-medium', className)} {...props} />
}

function CardDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return <p data-slot="card-description" className={cn('text-muted-foreground basis-full text-xs leading-snug', className)} {...props} />
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-5 py-4', className)} {...props} />
}

export { Card, CardContent, CardDescription, CardHeader, CardTitle, HighlightCard }
