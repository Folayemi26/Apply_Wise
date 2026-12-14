import { CheckCircle2, ChevronDown, CircleDashed, UserPlus } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { EvidenceQuote } from '@/components/Evidence'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import type { ResumeSummary } from '@/domain/resume'
import { assessCoverage, type CoverageTier, type SkillCoverage, tierTotal } from '@/resume/coverage'
import { skillsToOffer } from '@/resume/profile-skills'
import { useAppStore } from '@/state/use-app-store'

const TIER_LABELS: Record<CoverageTier, string> = { required: 'Required', preferred: 'Preferred' }

/** Which skills the scanned posting names, and where (if anywhere) the chosen resume shows them. */
export function KeywordCoverage({ resumes }: { resumes: ResumeSummary[] }) {
  const job = useAppStore((s) => s.current.extraction)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectId = useId()
  const resume = resumes.find((r) => r.id === selectedId) ?? resumes[0]
  const coverage = useMemo(() => (job && resume ? assessCoverage(job, resume) : null), [job, resume])

  if (!resume) return null

  return (
    <Card data-testid="keyword-coverage">
      <CardHeader>
        <CardTitle>Keyword coverage</CardTitle>
        <CardDescription>Skills this posting names, and the lines in your resume that show them.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {resumes.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={selectId} className="text-[13px]">
              Resume version
            </Label>
            <NativeSelect id={selectId} value={resume.id} onChange={(event) => setSelectedId(event.target.value)}>
              {resumes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}

        {!job || !coverage ? (
          <p className="text-muted-foreground text-[13px]" data-testid="coverage-no-job">
            Scan a job posting to see keyword coverage for “{resume.name}”.
          </p>
        ) : !coverage.hasPostingSkills ? (
          <p className="text-muted-foreground text-[13px]" data-testid="coverage-no-skills">
            This posting doesn't name any skills ApplyWise recognizes, so there's nothing to compare.
          </p>
        ) : (
          <>
            <p className="text-[13px] font-medium" data-testid="coverage-summary">
              {(['required', 'preferred'] as const)
                .filter((tier) => tierTotal(coverage.tiers[tier]) > 0)
                .map((tier) => `${TIER_LABELS[tier]}: ${coverage.tiers[tier].found.length} of ${tierTotal(coverage.tiers[tier])} found`)
                .join(' · ') || 'The posting only mentions skills in passing.'}
            </p>
            {(['required', 'preferred'] as const).map((tier) =>
              tierTotal(coverage.tiers[tier]) === 0 ? null : (
                <section key={tier} className="space-y-1.5" aria-label={`${TIER_LABELS[tier]} skills`}>
                  <p className="eyebrow">{TIER_LABELS[tier]} skills</p>
                  <ul className="divide-y">
                    {[...coverage.tiers[tier].found, ...coverage.tiers[tier].missing].map((item) => (
                      <SkillRow key={item.name} item={item} />
                    ))}
                  </ul>
                </section>
              ),
            )}
            {coverage.mentioned.length > 0 && (
              <p className="text-muted-foreground text-[12.5px] leading-snug">
                Also mentioned, not counted: {coverage.mentioned.map((item) => item.name).join(', ')}.
              </p>
            )}
          </>
        )}

        <p className="text-muted-foreground text-[12.5px] leading-snug">
          Only skills in ApplyWise's skills list are compared. Wording outside it, and how well you know a skill, aren't checked.
        </p>

        <AddSkills key={resume.id} resume={resume} />
      </CardContent>
    </Card>
  )
}

function SkillRow({ item }: { item: SkillCoverage }) {
  const [open, setOpen] = useState(false)
  const quotesId = useId()
  return (
    <li className="py-2" data-testid={`coverage-${item.name}`}>
      <div className="flex items-center gap-2">
        {item.found ? (
          <CheckCircle2 className="text-success size-4 shrink-0" aria-hidden />
        ) : (
          <CircleDashed className="text-muted-foreground size-4 shrink-0" aria-hidden />
        )}
        <span className="min-w-0 flex-1 text-[14px] font-medium">{item.name}</span>
        <Badge variant={item.found ? 'success' : 'neutral'} data-testid="coverage-status">
          {item.found ? 'Found' : 'Missing'}
        </Badge>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Show quotes for ${item.name}`}
          aria-expanded={open}
          aria-controls={quotesId}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown className={open ? 'rotate-180' : undefined} />
        </Button>
      </div>
      {open && (
        <div id={quotesId} className="mt-2 space-y-2 pl-6">
          <EvidenceQuote evidence={item.postingEvidence} />
          {item.found ? (
            item.resumeEvidence.map((evidence) => <EvidenceQuote key={`${evidence.location}|${evidence.text}`} evidence={evidence} />)
          ) : (
            <p className="text-muted-foreground text-[12.5px]">Not found in this resume.</p>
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
