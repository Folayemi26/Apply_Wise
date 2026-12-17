import { ChevronDown, Lightbulb } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ResumeSummary } from '@/domain/resume'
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

/**
 * Things the applicant has already shown ApplyWise that the chosen version doesn't show for this posting.
 * It follows the version picked in Keyword coverage.
 */
export function ResumeSuggestions({ resumes, selectedId }: { resumes: ResumeSummary[]; selectedId: string | null }) {
  const job = useAppStore((s) => s.current.extraction)
  const profile = useAppStore((s) => s.profile)
  const resume = resumes.find((r) => r.id === selectedId) ?? resumes[0]
  const result = useMemo(() => (job && resume ? suggestImprovements(job, resumes, resume.id, profile) : null), [job, resumes, resume, profile])

  if (!resume || !job || !result) return null

  const skills = result.suggestions.filter((s) => s.skill !== null)
  const details = result.suggestions.filter((s) => s.skill === null)

  return (
    <Card data-testid="resume-suggestions">
      <CardHeader>
        <p className="eyebrow basis-full">Suggestions for this version</p>
        <CardTitle className="break-words">{resume.name}</CardTitle>
        <CardDescription>What you've already shown ApplyWise that this version doesn't show for this posting.</CardDescription>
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
            {result.suggestions.length === 0 && (
              <p className="text-[13px]" data-testid="suggestions-none">
                Nothing to suggest for this version: it already shows everything here that ApplyWise found in your other versions and profile.
              </p>
            )}
            {(['required', 'preferred'] as const).map((tier) => {
              const items = skills.filter((s) => s.tier === tier)
              return items.length === 0 ? null : (
                <section key={tier} className="space-y-1.5" aria-label={`${TIER_LABELS[tier]} skills to surface`}>
                  <p className="eyebrow">{TIER_LABELS[tier]} skills</p>
                  <ul className="divide-y">
                    {items.map((item) => (
                      <SuggestionRow key={item.id} item={item} />
                    ))}
                  </ul>
                </section>
              )
            })}
            {details.length > 0 && (
              <section className="space-y-1.5" aria-label="Details to surface">
                <p className="eyebrow">Details</p>
                <ul className="divide-y">
                  {details.map((item) => (
                    <SuggestionRow key={item.id} item={item} />
                  ))}
                </ul>
              </section>
            )}

            {result.notShown.length > 0 && (
              <section className="space-y-1.5 border-t pt-3" aria-label="Not shown in your resumes or profile" data-testid="suggestions-not-shown">
                <p className="eyebrow">Not shown in your resumes or profile</p>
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
              </section>
            )}

            {result.profileUnused && (
              <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="suggestions-profile-hint">
                Add your skills, GPA, or graduation date in Profile for more suggestions.
              </p>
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

function SuggestionRow({ item }: { item: Suggestion }) {
  const [open, setOpen] = useState(false)
  const quotesId = useId()
  const label = item.skill ?? KIND_LABELS[item.kind]
  return (
    <li className="space-y-2 py-2.5" data-testid={`suggestion-${item.id}`} data-kind={item.kind}>
      <div className="flex items-start gap-2">
        <Lightbulb className="text-violet mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[14px] font-medium">{label}</span>
            <Badge variant="violet">{item.skill ? KIND_LABELS[item.kind] : TIER_LABELS[item.tier]}</Badge>
          </div>
          <p className="text-[13px] leading-snug" data-testid="suggestion-text">
            {item.text}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Show evidence for ${label}`}
          aria-expanded={open}
          aria-controls={quotesId}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown className={open ? 'rotate-180' : undefined} />
        </Button>
      </div>
      {open && (
        <div id={quotesId} className="space-y-2 pl-6" data-testid="suggestion-evidence">
          {item.evidence.map((evidence) => (
            <EvidenceQuote key={`${evidence.location}|${evidence.text}`} evidence={evidence} />
          ))}
        </div>
      )}
    </li>
  )
}
