import type { AiJobAnalysis, SponsorshipSignal } from '@shared/contract.ts'
import type { Evidence } from '@/domain/evidence'
import type { JobExtraction } from '@/domain/job'

/** Normalizes text so quotes match regardless of curly quotes, dashes, or spacing. */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'.…]+|[\s"'.…]+$/g, '')
    .trim()
}

const MIN_QUOTE_CHARS = 8

export interface QuotedEvidence {
  text: string
  evidence: Evidence
}

export interface VerifiedAnalysis {
  summary: { text: string; evidence: Evidence[] } | null
  responsibilities: QuotedEvidence[]
  requiredQualifications: QuotedEvidence[]
  preferredQualifications: QuotedEvidence[]
  sponsorshipSignals: { signal: SponsorshipSignal; evidence: Evidence }[]
  applicationMaterials: { name: string; requirement: 'required' | 'optional' | 'conditional' | 'unknown'; evidence: Evidence }[]
  /** AI items discarded because their quote was not found in the posting. */
  dropped: number
}

/**
 * Keeps only AI claims whose quote appears verbatim in the extracted posting
 * (or a visible form label). Everything else is discarded and counted.
 */
export function verifyAnalysis(analysis: AiJobAnalysis, job: JobExtraction): VerifiedAnalysis {
  const sources = [
    ...job.blocks.map((block) => ({
      norm: normalizeForMatch(block.text),
      source: (job.descriptionLocation.startsWith('Structured') ? 'structured_data' : 'job_description') as Evidence['source'],
      location: block.section ? `Section "${block.section}"` : job.descriptionLocation,
    })),
    ...(job.applicationForm ?? []).map((field) => ({
      norm: normalizeForMatch(field.label),
      source: 'application_form' as const,
      location: `Application question "${field.label.slice(0, 80)}"`,
    })),
  ]
  let dropped = 0

  const locate = (quote: string): Evidence | null => {
    const norm = normalizeForMatch(quote)
    if (norm.length < MIN_QUOTE_CHARS) return null
    const hit = sources.find((s) => s.norm.includes(norm))
    return hit ? { text: quote.trim(), source: hit.source, location: `${hit.location} (quoted by AI)` } : null
  }
  const keep = <T extends { quote: string }, R>(items: T[], build: (item: T, evidence: Evidence) => R): R[] =>
    items.flatMap((item) => {
      const evidence = locate(item.quote)
      if (!evidence) {
        dropped++
        return []
      }
      return [build(item, evidence)]
    })

  const summaryEvidence = analysis.summary.quotes.flatMap((quote) => {
    const evidence = locate(quote)
    if (!evidence) dropped++
    return evidence ? [evidence] : []
  })

  return {
    // A summary with no verifiable quote is not shown at all.
    summary: summaryEvidence.length ? { text: analysis.summary.text, evidence: summaryEvidence } : null,
    responsibilities: keep(analysis.responsibilities, (item, evidence) => ({ text: item.text, evidence })),
    requiredQualifications: keep(analysis.requiredQualifications, (item, evidence) => ({ text: item.text, evidence })),
    preferredQualifications: keep(analysis.preferredQualifications, (item, evidence) => ({ text: item.text, evidence })),
    sponsorshipSignals: keep(analysis.sponsorshipSignals, (item, evidence) => ({ signal: item.signal, evidence })),
    applicationMaterials: keep(analysis.applicationMaterials, (item, evidence) => ({
      name: item.name,
      requirement: item.requirement,
      evidence,
    })),
    dropped,
  }
}
