import { ChevronDown, TrendingUp } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ResumeSummary } from '@/domain/resume'
import { assessCoverage } from '@/resume/coverage'
import { scoreGain } from '@/resume/match'
import { type Suggestion, type SuggestionKind, type SuggestionTier, suggestImprovements } from '@/resume/suggestions'
import { useAppStore } from '@/state/use-app-store'
import { AiFeedback } from './AiFeedback'

const TIER_LABELS: Record<SuggestionTier, string> = { required: 'Required', preferred: 'Preferred' }

const KIND_LABELS: Record<SuggestionKind, string> = {
  contact_only: 'Only in contact details',
  other_section: 'Only under another heading',
  other_version: 'In another version',
  profile: 'In your profile',
  gpa: 'GPA',
  graduation: 'Graduation date',
}

const FOOTER =
  "Based only on your other versions and your profile. ApplyWise doesn't write resume text, and every suggestion is yours to accept or ignore."

/** A short action for each suggestion, so the list reads as steps. */
function titleOf(item: Suggestion): string {
  switch (item.kind) {
    case 'other_version':
    case 'profile':
      return `Add ${item.skill}`
    case 'other_section':
      return `List ${item.skill} in your Skills section`
    case 'contact_only':
      return `Name ${item.skill} in your experience`
    case 'gpa':
      return 'Add your GPA'
    case 'graduation':
      return 'Add your graduation date'
  }
}

/**
 * Things the applicant has already shown ApplyWise that the chosen version doesn't show for this posting,
 * as numbered steps. Each skill step shows how much the match rating would rise. It follows the version
 * picked in the match card.
 */
export function ResumeSuggestions({ resumes, selectedId }: { resumes: ResumeSummary[]; selectedId: string | null }) {
  const job = useAppStore((s) => s.current.extraction)
  const profile = useAppStore((s) => s.profile)
  const resume = resumes.find((r) => r.id === selectedId) ?? resumes[0]
  const result = useMemo(() => (job && resume ? suggestImprovements(job, resumes, resume.id, profile) : null), [job, resumes, resume, profile])
  const coverage = useMemo(() => (job && resume ? assessCoverage(job, resume) : null), [job, resume])
  const [showNotShown, setShowNotShown] = useState(false)
  const notShownId = useId()

  if (!resume || !job || !result || !coverage) return null

  const gains = new Map(result.suggestions.map((item) => [item.id, item.skill ? scoreGain(coverage, item.skill) : 0]))
  // Biggest rise first, required before preferred, and the GPA and graduation details last.
  const steps = [...result.suggestions].sort(
    (a, b) =>
      Number(a.skill === null) - Number(b.skill === null) ||
      (gains.get(b.id) ?? 0) - (gains.get(a.id) ?? 0) ||
      Number(a.tier === 'preferred') - Number(b.tier === 'preferred'),
  )
  const potential = scoreGain(
    coverage,
    result.suggestions.flatMap((item) => (item.skill ? [item.skill] : [])),
  )

  return (
    <Card data-testid="resume-suggestions">
      <CardHeader>
        <p className="eyebrow basis-full">Suggested improvements</p>
        <CardTitle className="min-w-0 flex-1 break-words">{resume.name}</CardTitle>
        {potential > 0 && (
          <Badge variant="success" data-testid="suggestions-potential">
            Up to +{potential}%
          </Badge>
        )}
        <CardDescription>Things you've already shown ApplyWise, in another version or your profile, that this version doesn't show.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {result.status === 'no_text' ? (
          <p className="text-muted-foreground text-[13px]" data-testid="suggestions-no-text">
            ApplyWise couldn't read text from this version, so it can't suggest anything.
          </p>
        ) : result.status === 'nothing_to_compare' ? (
          <p className="text-muted-foreground text-[13px]" data-testid="suggestions-nothing-to-compare">
            This posting names no skills ApplyWise recognizes and states no GPA minimum or graduation window, so there's nothing to suggest.
          </p>
        ) : (
          <>
            {steps.length === 0 ? (
              <p className="text-[13px]" data-testid="suggestions-none">
                Nothing to suggest for this version: it already shows everything here that ApplyWise found in your other versions and profile.
              </p>
            ) : (
              <ol className="space-y-3" aria-label="Suggestions">
                {steps.map((item, index) => (
                  <SuggestionStep key={item.id} item={item} number={index + 1} gain={gains.get(item.id) ?? 0} />
                ))}
              </ol>
            )}

            {result.profileUnused && (
              <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="suggestions-profile-hint">
                Add your skills, GPA, or graduation date in Profile for more suggestions.
              </p>
            )}

            {result.notShown.length > 0 && (
              <section className="border-t pt-3" aria-label="Not shown in your resumes or profile" data-testid="suggestions-not-shown">
                <Button
                  variant="ghost"
                  size="sm"
                  className="-ml-2"
                  aria-expanded={showNotShown}
                  aria-controls={notShownId}
                  onClick={() => setShowNotShown(!showNotShown)}
                >
                  <ChevronDown className={showNotShown ? 'rotate-180' : undefined} /> Not in your resumes or profile ({result.notShown.length})
                </Button>
                {showNotShown && (
                  <div id={notShownId} className="mt-2 space-y-2">
                    <p className="text-muted-foreground text-[12.5px] leading-snug">
                      ApplyWise found no sign of these in anything you've added. Only include one if you really have it.
                    </p>
                    <ul className="flex flex-wrap gap-1.5">
                      {result.notShown.map((item) => (
                        <li key={item.name}>
                          <Badge variant="neutral" title={item.evidence.text} data-testid={`not-shown-${item.name}`}>
                            {item.name} · {TIER_LABELS[item.tier]}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <p className="text-muted-foreground text-[12.5px] leading-snug">{FOOTER}</p>

        {/* Optional and separate: every card above works without it, offline or with no backend. */}
        {result.status !== 'no_text' && <AiFeedback key={resume.id} resume={resume} job={job} />}
      </CardContent>
    </Card>
  )
}

function SuggestionStep({ item, number, gain }: { item: Suggestion; number: number; gain: number }) {
  const [open, setOpen] = useState(false)
  const quotesId = useId()
  const label = item.skill ?? KIND_LABELS[item.kind]
  return (
    <li className="rounded-xl border p-3.5" data-testid={`suggestion-${item.id}`} data-kind={item.kind}>
      <div className="flex items-start gap-3">
        <span aria-hidden className="bg-violet-soft text-violet flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold">
          {number}
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-[14px] leading-snug font-semibold">{titleOf(item)}</p>
            {gain > 0 && (
              <Badge variant="success" className="shrink-0" data-testid="suggestion-gain">
                <TrendingUp aria-hidden /> +{gain}%<span className="sr-only"> match</span>
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground text-[12px]">
            {TIER_LABELS[item.tier]} · {item.skill ? KIND_LABELS[item.kind] : 'From your profile'}
          </p>
          <p className="text-[13px] leading-snug" data-testid="suggestion-text">
            {item.text}
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2.5"
            aria-expanded={open}
            aria-controls={quotesId}
            onClick={() => setOpen(!open)}
          >
            <ChevronDown className={open ? 'rotate-180' : undefined} /> {open ? 'Hide evidence' : 'Show evidence'}
            <span className="sr-only"> for {label}</span>
          </Button>
          {open && (
            <div id={quotesId} className="space-y-2" data-testid="suggestion-evidence">
              {item.evidence.map((evidence) => (
                <EvidenceQuote key={`${evidence.location}|${evidence.text}`} evidence={evidence} />
              ))}
            </div>
          )}
        </div>
      </div>
    </li>
  )
}
