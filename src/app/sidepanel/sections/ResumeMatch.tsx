import { ChevronDown, UserRound } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useAuthorization } from '@/components/AuthorizationBadge'
import { ProgressRing } from '@/components/ProgressRing'
import { Button } from '@/components/ui/button'
import { Card, CardContent, HighlightCard } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { isProfileEmpty } from '@/domain/profile'
import type { ResumeSummary } from '@/domain/resume'
import { cn } from '@/lib/utils'
import { assessCoverage } from '@/resume/coverage'
import { unrecognizedRequirements } from '@/resume/requirements'
import { BAND_LABELS, type MatchBand, matchScore, profileFit, REQUIRED_WEIGHT, type TierCount } from '@/resume/match'
import { assessEligibility } from '@/rules/eligibility'
import { useAppStore } from '@/state/use-app-store'

const BAND_TEXT: Record<MatchBand, string> = {
  strong: "This version shows most of the skills this posting asks for.",
  good: "This version shows many of the posting's skills. A few focused additions could help.",
  partial: "This version shows some of the posting's skills. The suggestions below may help.",
  low: 'This version shows few of the skills this posting names. Check the missing ones below.',
}

/**
 * The skill match for the chosen resume version: one percentage from the keyword coverage counts
 * (required skills weighted twice), the counts behind it, and how the profile compares. The version
 * picker lives here, and every card below follows it.
 */
export function ResumeMatch({
  resumes,
  selectedId,
  onSelect,
}: {
  resumes: ResumeSummary[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const job = useAppStore((s) => s.current.extraction)
  const profile = useAppStore((s) => s.profile)
  const setProfileOpen = useAppStore((s) => s.setProfileOpen)
  const authorization = useAuthorization(job)
  const selectId = useId()
  const howId = useId()
  const [showHow, setShowHow] = useState(false)
  const resume = resumes.find((r) => r.id === selectedId) ?? resumes[0]
  const score = useMemo(() => (job && resume ? matchScore(assessCoverage(job, resume)) : null), [job, resume])
  const uncounted = useMemo(() => (job ? unrecognizedRequirements(job).length : 0), [job])
  const profileEmpty = isProfileEmpty(profile)
  const fit = useMemo(
    () =>
      job && authorization.assessment && !profileEmpty ? profileFit(assessEligibility(job, profile, authorization.assessment).results) : null,
    [job, authorization.assessment, profile, profileEmpty],
  )

  if (!resume) return null

  const picker = resumes.length > 1 && (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={selectId} className="text-[13px]">
        Resume version
      </Label>
      <NativeSelect id={selectId} value={resume.id} onChange={(event) => onSelect(event.target.value)}>
        {resumes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </NativeSelect>
    </div>
  )

  if (!job || !score) {
    return (
      <Card data-testid="resume-match">
        <CardContent className="space-y-3 pt-5">
          {picker}
          <p className="text-muted-foreground text-[13px] leading-snug" data-testid={job ? 'match-no-score' : 'coverage-no-job'}>
            {job
              ? "This posting doesn't name any skills ApplyWise recognizes, so there's no match rating. The suggestions below still check your GPA and graduation date."
              : `Scan a job posting to see how “${resume.name}” matches it.`}
          </p>
        </CardContent>
      </Card>
    )
  }

  const { required, preferred } = score
  return (
    <HighlightCard className="space-y-4 p-4 xs:p-5" data-testid="resume-match">
      {picker}
      <div className="flex items-center gap-4">
        <ProgressRing value={score.percent} max={100} size={96} strokeWidth={8} label={`${score.percent}% skill match`}>
          <span className="text-[24px] font-semibold tabular-nums">{score.percent}%</span>
          <span className="text-muted-foreground mt-1 text-[11.5px]">match</span>
        </ProgressRing>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="eyebrow">Skill match · {resume.name}</p>
          <p className="display text-[21px] leading-tight" data-testid="match-band">
            {BAND_LABELS[score.band]}
          </p>
          <p className="text-muted-foreground text-[13px] leading-snug">{BAND_TEXT[score.band]}</p>
        </div>
      </div>

      <dl className="bg-card grid grid-cols-3 divide-x rounded-xl border" data-testid="match-tiles">
        <Tile label="Required skills" count={required} />
        <Tile label="Preferred skills" count={preferred} />
        <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-3 text-center">
          <dt className="text-muted-foreground text-[11.5px] leading-tight">Profile fit</dt>
          <dd className="text-[15px] font-semibold tabular-nums" data-testid="match-profile-fit">
            {profileEmpty ? (
              <Button variant="link" size="sm" className="text-violet h-auto px-0 py-0 text-[12.5px]" onClick={() => setProfileOpen(true)}>
                <UserRound /> Add profile
              </Button>
            ) : fit ? (
              `${fit.found} / ${fit.total}`
            ) : (
              <span className="text-muted-foreground text-[12.5px] font-normal">Not stated</span>
            )}
          </dd>
        </div>
      </dl>

      {uncounted > 0 && (
        <p className="text-muted-foreground text-[12.5px] leading-snug" data-testid="match-uncounted">
          {uncounted === 1
            ? "1 requirement wasn't recognized as a skill and isn't counted; review it under Not counted in the skills card."
            : `${uncounted} requirements weren't recognized as skills and aren't counted; review them under Not counted in the skills card.`}
        </p>
      )}

      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2"
          aria-expanded={showHow}
          aria-controls={howId}
          onClick={() => setShowHow(!showHow)}
        >
          <ChevronDown className={cn(showHow && 'rotate-180')} /> How this is worked out
        </Button>
        {showHow && (
          <div id={howId} className="text-muted-foreground mt-1 space-y-2 text-[12.5px] leading-snug" data-testid="match-how">
            <p>
              Required skills count twice as much as preferred ones: ({REQUIRED_WEIGHT} ×{' '}
              {required.found} + {preferred.found}) ÷ ({REQUIRED_WEIGHT} × {required.total} + {preferred.total}) = {score.percent}%.
            </p>
            <p>
              Only skills in ApplyWise's skills list are compared, and only the resume's text is checked, not how well you know a skill.
              Profile fit compares your profile with the posting's degree, graduation, GPA, and experience requirements; it isn't part of the
              percentage.
            </p>
            <p>It isn't an ATS score and doesn't predict your chances of being hired.</p>
          </div>
        )}
      </div>
    </HighlightCard>
  )
}

function Tile({ label, count }: { label: string; count: TierCount }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-1.5 py-3 text-center">
      <dt className="text-muted-foreground text-[11.5px] leading-tight">{label}</dt>
      <dd className="text-[15px] font-semibold tabular-nums">
        {count.total ? `${count.found} / ${count.total}` : <span className="text-muted-foreground text-[12.5px] font-normal">None listed</span>}
      </dd>
    </div>
  )
}
