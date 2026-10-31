import type { SponsorshipSignal } from '@shared/contract.ts'
import type { Evidence } from '@/domain/evidence'
import type { AuthField, SponsorshipAssessment } from '@/domain/sponsorship'
import { withCategory } from '@/rules/sponsorship'
import type { VerifiedAnalysis } from './verify'

const DEFAULTS = new Set(['not_stated', 'not_mentioned', 'unknown'])

/**
 * Fills gaps in a rule field from verified AI evidence. Rules win: AI only
 * sets a field the rules left at its default, and a disagreement with an
 * explicit rule result becomes "needs verification".
 */
function mergeField<S extends string>(field: AuthField<S>, aiStatus: S, evidence: Evidence[]): AuthField<S> {
  if (!evidence.length) return field
  if (DEFAULTS.has(field.status)) return { status: aiStatus, evidence, method: 'ai' }
  if (field.status === aiStatus || field.status === 'needs_verification') return field
  return { status: 'needs_verification', evidence: [...field.evidence, ...evidence], method: field.method }
}

export function mergeAiSignals(base: SponsorshipAssessment, ai: VerifiedAnalysis['sponsorshipSignals']): SponsorshipAssessment {
  if (!ai.length) return base
  const quotes = (signal: SponsorshipSignal) => ai.filter((s) => s.signal === signal).map((s) => s.evidence)

  const merged: SponsorshipAssessment = {
    ...base,
    currentAuthorization: mergeField(base.currentAuthorization, 'required', quotes('current_authorization_required')),
    citizenship: mergeField(base.citizenship, 'citizens_only', quotes('citizenship_required')),
    permanentAuthorization: mergeField(base.permanentAuthorization, 'required', quotes('permanent_residency_required')),
    cpt: mergeField(mergeField(base.cpt, 'accepted', quotes('cpt_accepted')), 'excluded', quotes('cpt_excluded')),
    opt: mergeField(mergeField(base.opt, 'accepted', quotes('opt_accepted')), 'excluded', quotes('opt_excluded')),
    stemOpt: mergeField(mergeField(base.stemOpt, 'accepted', quotes('stem_opt_accepted')), 'excluded', quotes('stem_opt_excluded')),
    clearance: mergeField(base.clearance, 'required', quotes('clearance_required')),
    exportControl: mergeField(base.exportControl, 'required', quotes('export_control')),
    futureSponsorship: mergeField(
      mergeField(base.futureSponsorship, 'permitted', quotes('sponsorship_available')),
      'prohibited',
      quotes('sponsorship_unavailable'),
    ),
  }

  // A contradiction the rules already found stands as is.
  if (base.conflict) return merged

  const ruleProhibits = base.category === 'unavailable' ? base.categoryEvidence : []
  const ruleOffers = base.category === 'available' ? base.categoryEvidence : []
  return withCategory(
    merged,
    [...ruleProhibits, ...quotes('sponsorship_unavailable')],
    [...ruleOffers, ...quotes('sponsorship_available')],
  )
}
