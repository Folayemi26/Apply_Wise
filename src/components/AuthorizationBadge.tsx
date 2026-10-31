import { Badge, type BadgeVariant, StatusDot } from '@/components/ui/badge'
import type { JobExtraction } from '@/domain/job'
import { type AuthorizationStatus, type AuthorizationSummary, authorizationPill } from '@/lib/summaries'
import { assessmentFor } from '@/services/ai-analysis'
import { useAppStore } from '@/state/use-app-store'

// Green only for an explicit offer; anything uncertain stays neutral or amber.
export const AUTHORIZATION_VARIANTS: Record<AuthorizationStatus, BadgeVariant> = {
  available: 'success',
  unavailable: 'destructive',
  restrictions: 'warning',
  unclear: 'neutral',
  needs_verification: 'warning',
  unable_to_verify: 'warning',
}

/** Rule assessment merged with any verified AI signals for this job. */
export function useAuthorization(job: JobExtraction | null): AuthorizationSummary {
  const ai = useAppStore((s) => s.current.ai)
  return authorizationPill(job, job ? assessmentFor(job, ai) : null)
}

export function AuthorizationBadge({ job }: { job: JobExtraction | null }) {
  const summary = useAuthorization(job)
  return (
    <Badge variant={AUTHORIZATION_VARIANTS[summary.status]} data-testid="authorization-status">
      <StatusDot />
      {summary.label}
    </Badge>
  )
}
