import { Check, ChevronDown, CircleDashed, UserPlus } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { ResumeSummary } from '@/domain/resume'
import { cn } from '@/lib/utils'
import { assessCoverage, type CoverageTier, type SkillCoverage, tierTotal } from '@/resume/coverage'
import { skillsToOffer } from '@/resume/profile-skills'
import { unrecognizedRequirements } from '@/resume/requirements'
import { useAppStore } from '@/state/use-app-store'

const TIER_LABELS: Record<CoverageTier, string> = { required: 'Required', preferred: 'Preferred' }

/** Which skills the scanned posting names, and where (if anywhere) the chosen resume shows them. */
export function KeywordCoverage({
  resumes,
  selectedId,
}: {
  resumes: ResumeSummary[]
  /** The version to compare; the newest when null or no longer stored. Picked in the match card. */
  selectedId: string | null
}) {
  const job = useAppStore((s) => s.current.extraction)
  const resume = resumes.find((r) => r.id === selectedId) ?? resumes[0]
  const coverage = useMemo(() => (job && resume ? assessCoverage(job, resume) : null), [job, resume])
  const toReview = useMemo(() => (job ? unrecognizedRequirements(job) : []), [job])
  const [open, setOpen] = useState<string | null>(null)
  const [showMore, setShowMore] = useState(false)
  const moreId = useId()

  if (!resume || !job || !coverage) return null

  const found = [...coverage.tiers.required.found, ...coverage.tiers.preferred.found]
  const missing = [...coverage.tiers.required.missing, ...coverage.tiers.preferred.missing]
  const extras = coverage.mentioned.length + toReview.length

  return (
    <Card data-testid="keyword-coverage">
      <CardHeader>
        <CardTitle>Skills in this posting</CardTitle>
        <CardDescription>Tap a skill to see the posting's line and the line in your resume.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {!coverage.hasPostingSkills ? (
          <p className="text-muted-foreground text-[13px]" data-testid="coverage-no-skills">
            This posting doesn't name any skills ApplyWise recognizes, so there's nothing to compare.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground text-[12.5px]" data-testid="coverage-summary">
              {(['required', 'preferred'] as const)
                .filter((tier) => tierTotal(coverage.tiers[tier]) > 0)
                .map((tier) => `${TIER_LABELS[tier]}: ${coverage.tiers[tier].found.length} of ${tierTotal(coverage.tiers[tier])} detected`)
                .join(' · ') || 'The posting only mentions skills in passing.'}
            </p>
            {([
              ['found', 'Found in your resume', found],
              ['missing', 'Missing from this version', missing],
            ] as const).map(([key, title, items]) =>
              items.length === 0 ? null : (
                <section key={key} className="space-y-2" aria-label={title} data-testid={`skills-${key}`}>
                  <p className="text-[13px] font-semibold">
                    {title} <span className="text-muted-foreground font-normal">({items.length})</span>
                  </p>
                  <ul className="flex flex-wrap gap-2">
                    {items.map((item) => (
                      <SkillChip
                        key={`${item.kind}|${item.name}`}
                        item={item}
                        open={open === item.name}
                        onToggle={() => setOpen(open === item.name ? null : item.name)}
                      />
                    ))}
                  </ul>
                </section>
              ),
            )}
          </>
        )}

        {extras > 0 && (
          <div className="border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2"
              aria-expanded={showMore}
              aria-controls={moreId}
              onClick={() => setShowMore(!showMore)}
            >
              <ChevronDown className={showMore ? 'rotate-180' : undefined} /> Not counted ({extras})
            </Button>
            {showMore && (
              <div id={moreId} className="mt-2 space-y-4">
                {coverage.mentioned.length > 0 && (
                  <p className="text-muted-foreground text-[12.5px] leading-snug">
                    Also mentioned, not counted: {coverage.mentioned.map((item) => item.name).join(', ')}.
                  </p>
                )}
                {toReview.length > 0 && (
                  <section className="space-y-1.5" aria-label="Requirements to review yourself" data-testid="requirements-to-review">
                    <p className="eyebrow">Requirements to review yourself</p>
                    <p className="text-muted-foreground text-[12.5px] leading-snug">
                      ApplyWise doesn't recognize a skill in these, so they aren't counted. Check that your resume covers them.
                    </p>
                    <ul className="space-y-2">
                      {toReview.map((item) => (
                        <li key={`${item.kind}|${item.evidence.text}`} className="space-y-1">
                          <Badge variant="neutral">{TIER_LABELS[item.kind]}</Badge>
                          <EvidenceQuote evidence={item.evidence} />
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        <AddSkills key={resume.id} resume={resume} />
      </CardContent>
    </Card>
  )
}

/** One skill as a chip. Open, it takes the full row and shows the quotes under it. */
function SkillChip({ item, open, onToggle }: { item: SkillCoverage; open: boolean; onToggle: () => void }) {
  const quotesId = useId()
  const tier = item.kind === 'preferred' ? 'preferred' : 'required'
  return (
    <li className={open ? 'basis-full space-y-2' : undefined} data-testid={`coverage-${item.name}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={quotesId}
        onClick={onToggle}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors',
          'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px]',
          item.found
            ? 'border-success/30 bg-success-soft text-success hover:border-success/60'
            : 'border-warning/30 bg-warning-soft text-warning hover:border-warning/60',
        )}
      >
        {item.found ? <Check className="size-3.5" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
        {/* The visible text stays inside the accessible name: "Show quotes for Java · Required, Skill not detected". */}
        <span className="sr-only">Show quotes for </span>
        {item.name}
        {!item.found && <span className="text-[11.5px] font-normal">· {TIER_LABELS[tier]}</span>}
        <span className="sr-only" data-testid="coverage-status">
          {item.found ? 'Skill detected' : 'Skill not detected'}
        </span>
      </button>
      {open && (
        <div id={quotesId} className="bg-secondary/60 space-y-2 rounded-xl p-3">
          <EvidenceQuote evidence={item.postingEvidence} />
          {item.found ? (
            item.resumeEvidence.map((evidence) => <EvidenceQuote key={`${evidence.location}|${evidence.text}`} evidence={evidence} />)
          ) : (
            <p className="text-muted-foreground text-[12.5px]">Not detected in this resume's text. That doesn't mean you don't have this skill.</p>
          )}
        </div>
      )}
    </li>
  )
}

/** Copies chosen resume skills into the profile. Nothing changes until the user confirms. */
function AddSkills({ resume }: { resume: ResumeSummary }) {
  const profile = useAppStore((s) => s.profile)
  const addProfileSkills = useAppStore((s) => s.addProfileSkills)
  const offered = useMemo(() => skillsToOffer(resume, profile), [resume, profile])
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [added, setAdded] = useState<number | null>(null)

  if (!open) {
    return (
      <div className="space-y-2 border-t pt-3">
        <Button
          variant="soft"
          size="sm"
          onClick={() => {
            // Every offered skill starts ticked; the user unticks what they don't want.
            setChosen(new Set(offered))
            setAdded(null)
            setOpen(true)
          }}
        >
          <UserPlus /> Add these skills to my profile
        </Button>
        {added !== null && (
          <p role="status" className="text-success text-[13px] font-medium">
            Added {added} {added === 1 ? 'skill' : 'skills'} to your profile.
          </p>
        )}
      </div>
    )
  }

  if (offered.length === 0) {
    return (
      <div className="space-y-2 border-t pt-3" data-testid="add-skills">
        <p className="text-[13px]">Your profile already has every skill ApplyWise found in this resume.</p>
        <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
    )
  }

  return (
    <fieldset className="space-y-2.5 border-t pt-3" data-testid="add-skills">
      <legend className="text-[13px] leading-snug">
        Skills found in “{resume.name}” that aren't in your profile. Untick any you don't want to add.
      </legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {offered.map((skill) => (
          <label key={skill} className="flex items-center gap-2 text-[13px]">
            <input
              type="checkbox"
              className="accent-violet size-4"
              checked={chosen.has(skill)}
              onChange={(event) => {
                const next = new Set(chosen)
                if (event.target.checked) next.add(skill)
                else next.delete(skill)
                setChosen(next)
              }}
            />
            {skill}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={chosen.size === 0}
          onClick={() => {
            setAdded(addProfileSkills(offered.filter((skill) => chosen.has(skill))))
            setOpen(false)
          }}
        >
          Add {chosen.size} {chosen.size === 1 ? 'skill' : 'skills'}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </fieldset>
  )
}
