import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Evidence, ExtractionMethod, Field } from '@/domain/evidence'
import { cn } from '@/lib/utils'

const METHOD_LABELS: Record<ExtractionMethod, string> = {
  structured_data: 'structured job data',
  page_layout: 'page layout',
  rule: 'ApplyWise rule',
  ai: 'AI, verified against the posting',
}

const SOURCE_LABELS: Record<Evidence['source'], string> = {
  job_description: 'Job description',
  structured_data: 'Structured data',
  application_form: 'Application form',
  page_metadata: 'Page header',
  resume: 'Resume',
  profile: 'Your profile',
}

/** Verbatim quote in the Figma "What we found" style: lavender with a violet rule. */
export function EvidenceQuote({ evidence, className }: { evidence: Evidence; className?: string }) {
  return (
    <figure className={cn('space-y-1.5', className)}>
      <blockquote className="bg-highlight border-violet/70 text-foreground/85 rounded-r-lg border-l-[3px] px-3.5 py-2.5 text-[13px] leading-relaxed">
        “{evidence.text}”
      </blockquote>
      <figcaption className="text-muted-foreground pl-1 text-[11px]">
        {SOURCE_LABELS[evidence.source]} · {evidence.location}
      </figcaption>
    </figure>
  )
}

/** Collapsible "Source" disclosure listing the evidence behind a value. */
export function EvidenceList({
  evidence,
  method,
  label = 'Source',
}: {
  evidence: Evidence[]
  method?: ExtractionMethod | null
  label?: string
}) {
  if (!evidence.length) return null
  return (
    <details className="group">
      <summary className="text-muted-foreground hover:text-violet inline-flex cursor-pointer list-none items-center gap-0.5 rounded text-[12px] font-medium select-none">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" aria-hidden />
        <span>
          {label}
          {evidence.length > 1 ? ` (${evidence.length})` : ''}
        </span>
      </summary>
      <div className="mt-2 space-y-2.5">
        {evidence.map((item, i) => (
          <EvidenceQuote key={`${item.location}-${i}`} evidence={item} />
        ))}
        {method && <p className="text-muted-foreground pl-1 text-[11px]">Found by {METHOD_LABELS[method]}</p>}
      </div>
    </details>
  )
}

/** Label/value row from the "Role details" card, with "Not stated" for missing values. */
export function DetailRow<T>({
  label,
  field,
  format,
}: {
  label: string
  field: Field<T>
  format: (value: T) => ReactNode
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-muted-foreground shrink-0 text-[13px]">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] font-semibold">
        {field.status === 'found' && field.value !== null ? (
          format(field.value)
        ) : field.status === 'needs_verification' ? (
          <span className="text-warning">Needs verification</span>
        ) : (
          <span className="text-muted-foreground font-normal">Not stated</span>
        )}
      </dd>
    </div>
  )
}
