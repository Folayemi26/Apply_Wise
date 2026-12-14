import { BriefcaseBusiness, CalendarRange, Code2, GraduationCap, Info, Medal, Scale, Search, ShieldCheck, Sparkles, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { EvidenceList, EvidenceQuote } from '@/components/Evidence'
import { InsightRow, type InsightTone } from '@/components/InsightRow'
import { SectionHeader } from '@/components/SectionHeader'
import { StateMessage } from '@/components/StateMessage'
import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, HighlightCard } from '@/components/ui/card'
import {
  type EligibilityRecommendation,
  type EligibilityResult,
  RECOMMENDATION_LABELS,
  type RequirementCategory,
  type RequirementStatus,
  STATUS_LABELS,
} from '@/domain/eligibility'
import type { Field } from '@/domain/evidence'
import type { JobExtraction, Qualification, QualificationKind } from '@/domain/job'
import { DEGREE_LABELS, formatGraduationWindow } from '@/lib/format'
import type { AuthorizationStatus } from '@/lib/summaries'
import { cn } from '@/lib/utils'
import { useAuthorization } from '@/components/AuthorizationBadge'
import { AuthorizationDetails } from '@/components/AuthorizationDetails'
import { isProfileEmpty } from '@/domain/profile'
import type { SponsorshipAssessment } from '@/domain/sponsorship'
import { assessEligibility } from '@/rules/eligibility'
import { useAppStore } from '@/state/use-app-store'

const CARD_ICON: Record<AuthorizationStatus, string> = {
  available: 'text-success',
  unavailable: 'text-destructive',
  restrictions: 'text-warning',
  needs_verification: 'text-warning',
  unable_to_verify: 'text-warning',
  unclear: 'text-violet',
}

const STATUS_VARIANTS: Record<RequirementStatus, BadgeVariant> = {
  met: 'success',
  potential_gap: 'warning',
  not_met: 'destructive',
  unknown: 'neutral',
}

const CATEGORY_ICONS: Record<RequirementCategory, ReactNode> = {
  education: <GraduationCap />,
  field_of_study: <GraduationCap />,
  graduation: <CalendarRange />,
  gpa: <Medal />,
  experience: <BriefcaseBusiness />,
  skills: <Code2 />,
  authorization: <ShieldCheck />,
}

const STATUS_TONES: Record<RequirementStatus, InsightTone> = {
  met: 'success',
  potential_gap: 'warning',
  not_met: 'warning',
  unknown: 'neutral',
}

const RECOMMENDATION_TEXT: Record<EligibilityRecommendation, string> = {
  meets: 'Your profile meets every requirement this posting states that ApplyWise could check.',
  possible_gaps: "Some requirements may not match, or couldn't be checked. Review them below.",
  not_met: 'Your profile does not meet at least one required item the posting states.',
  insufficient: 'There is not enough information to compare. Add more to your profile, or check the posting directly.',
}

function YourFit({ eligibility, onEdit }: { eligibility: EligibilityResult | null; onEdit: () => void }) {
  if (!eligibility) {
    return (
      <Card data-testid="your-fit">
        <CardHeader>
          <UserRound className="text-violet size-5" aria-hidden />
          <CardTitle>Your fit</CardTitle>
          <CardDescription>
            Add an optional profile to compare yourself with this posting's requirements. It stays in this browser.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button size="sm" onClick={onEdit}>
            Add your profile
          </Button>
        </CardContent>
      </Card>
    )
  }
  const { results, recommendation } = eligibility
  return (
    <Card data-testid="your-fit">
      <CardHeader>
        <UserRound className="text-violet size-5" aria-hidden />
        <CardTitle>Your fit</CardTitle>
        <Button variant="ghost" size="sm" className="ml-auto -mr-2" onClick={onEdit}>
          Edit profile
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <p className="display text-[18px] leading-tight" data-testid="eligibility-verdict">
            {RECOMMENDATION_LABELS[recommendation]}
          </p>
          <p className="text-muted-foreground text-[13px] leading-snug">{RECOMMENDATION_TEXT[recommendation]}</p>
        </div>
        {results.length > 0 && (
          <div className="divide-y">
            {results.map((result) => (
              <InsightRow
                key={result.id}
                icon={CATEGORY_ICONS[result.category]}
                tone={STATUS_TONES[result.status]}
                title={
                  <>
                    {result.label}
                    {result.kind === 'preferred' && result.category !== 'skills' && (
                      <span className="text-muted-foreground font-normal"> · preferred</span>
                    )}
                  </>
                }
                subtitle={result.reasoning}
                pill={
                  <Badge variant={STATUS_VARIANTS[result.status]} data-testid={`fit-${result.id}`}>
                    {STATUS_LABELS[result.status]}
                  </Badge>
                }
              >
                <EvidenceList evidence={result.evidence} />
              </InsightRow>
            ))}
          </div>
        )}
        <p className="text-muted-foreground flex gap-2 text-xs leading-snug">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          Based only on what the posting states and what you entered. Informational, not an official eligibility, legal,
          or immigration determination.
        </p>
      </CardContent>
    </Card>
  )
}

function hasAiEvidence(a: SponsorshipAssessment) {
  return [a.currentAuthorization, a.futureSponsorship, a.citizenship, a.permanentAuthorization, a.cpt, a.opt, a.stemOpt, a.h1b, a.clearance, a.exportControl].some(
    (field) => field.method === 'ai',
  )
}

function LevelPill({ kind }: { kind: QualificationKind | 'stated' | null }) {
  if (kind === 'required') return <Badge variant="violet">Required</Badge>
  if (kind === 'preferred') return <Badge variant="neutral">Preferred</Badge>
  if (kind === 'stated') return <Badge variant="violet">Stated</Badge>
  return <Badge variant="neutral">Not stated</Badge>
}

interface BreakdownRow {
  key: string
  title: string
  icon: ReactNode
  field: Field<unknown>
  value: string | null
  level: QualificationKind | 'stated' | null
}

function breakdown(job: JobExtraction): BreakdownRow[] {
  const education = job.education.value
  const kindOf = (category: Qualification['categories'][number]): QualificationKind | 'stated' => {
    const match = job.qualifications.find((q) => q.categories.includes(category))
    return match?.kind ?? 'stated'
  }
  const required = job.skills.filter((s) => s.kind === 'required').map((s) => s.name)
  const preferred = job.skills.filter((s) => s.kind === 'preferred').map((s) => s.name)
  return [
    {
      key: 'degree',
      title: 'Degree',
      icon: <GraduationCap />,
      field: job.education,
      value: education
        ? [
            education.levels.map((level) => DEGREE_LABELS[level]).join(' or ') || 'Degree mentioned',
            education.fields.length ? `in ${education.fields.join(', ')}` : '',
            education.currentlyEnrolled ? '(currently enrolled)' : '',
          ]
            .filter(Boolean)
            .join(' ')
        : null,
      level: education ? kindOf('education') : null,
    },
    {
      key: 'graduation',
      title: 'Graduation window',
      icon: <CalendarRange />,
      field: job.graduation,
      value: job.graduation.value ? formatGraduationWindow(job.graduation.value) : null,
      level: job.graduation.value ? kindOf('graduation') : null,
    },
    {
      key: 'gpa',
      title: 'GPA',
      icon: <Medal />,
      field: job.gpa,
      value: job.gpa.value ? `Minimum ${job.gpa.value.minimum.toFixed(1)} / ${job.gpa.value.scale.toFixed(1)}` : null,
      level: job.gpa.value?.kind ?? null,
    },
    {
      key: 'experience',
      title: 'Experience',
      icon: <BriefcaseBusiness />,
      field: job.experience,
      value: job.experience.value ? `${job.experience.value.minYears}+ years` : null,
      level: job.experience.value?.kind ?? null,
    },
    {
      key: 'skills',
      title: 'Technical skills',
      icon: <Code2 />,
      field: {
        value: null,
        status: required.length || preferred.length ? 'found' : 'not_found',
        evidence: job.skills.filter((s) => s.kind !== 'mentioned').slice(0, 3).map((s) => s.evidence),
        method: 'rule',
        extractedAt: job.extractedAt,
      },
      value:
        [required.length ? `Required: ${required.join(', ')}` : '', preferred.length ? `Preferred: ${preferred.join(', ')}` : '']
          .filter(Boolean)
          .join(' · ') || null,
      level: required.length ? 'required' : preferred.length ? 'preferred' : null,
    },
  ]
}

function QualificationList({ items, empty }: { items: Qualification[]; empty: string }) {
  if (!items.length) return <p className="text-muted-foreground text-[13px]">{empty}</p>
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.id} className="space-y-1">
          <p className="flex gap-2.5 text-[13px] leading-snug">
            <span aria-hidden className="bg-violet/60 mt-[7px] size-1.5 shrink-0 rounded-full" />
            {item.text}
          </p>
          <div className="pl-4">
            <EvidenceList evidence={[item.evidence]} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function EligibilitySection() {
  const job = useAppStore((s) => s.current.extraction)
  const authorization = useAuthorization(job)
  const profile = useAppStore((s) => s.profile)
  const setProfileOpen = useAppStore((s) => s.setProfileOpen)

  if (!job) {
    return (
      <StateMessage icon={<Scale />} title="Nothing to review yet">
        Analyze a job posting to see its requirements and any work authorization language.
      </StateMessage>
    )
  }

  const eligibility =
    authorization.assessment && !isProfileEmpty(profile) ? assessEligibility(job, profile, authorization.assessment) : null
  const rows = breakdown(job)
  const stated = rows.filter((row) => row.value !== null).length
  const required = job.qualifications.filter((q) => q.kind === 'required')
  const preferred = job.qualifications.filter((q) => q.kind === 'preferred')

  return (
    <>
      <SectionHeader eyebrow="Requirements" title="Eligibility & sponsorship" />

      <YourFit eligibility={eligibility} onEdit={() => setProfileOpen(true)} />

      <HighlightCard
        className={cn(
          'flex gap-3.5 p-4 xs:p-5',
          authorization.status === 'available' && 'bg-success-soft border-success/25',
        )}
      >
        <div aria-hidden className={cn('bg-card flex size-11 shrink-0 items-center justify-center rounded-xl border', CARD_ICON[authorization.status])}>
          <ShieldCheck className="size-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="eyebrow">Visa sponsorship</p>
            {authorization.assessment && hasAiEvidence(authorization.assessment) && (
              <Badge variant="violet">
                <Sparkles /> Includes AI-found quotes
              </Badge>
            )}
          </div>
          <h3 className="display text-[20px] leading-tight" data-testid="authorization-label">
            {authorization.label}
          </h3>
          <p className="text-muted-foreground text-[13px] leading-snug">{authorization.description}</p>
        </div>
      </HighlightCard>

      <Card>
        <CardHeader>
          <Search className="text-violet size-5" aria-hidden />
          <CardTitle>What we found</CardTitle>
          <span className="text-muted-foreground ml-auto text-xs">
            {authorization.evidence.length} statement{authorization.evidence.length === 1 ? '' : 's'}
          </span>
        </CardHeader>
        <CardContent className="space-y-3">
          {authorization.evidence.length ? (
            authorization.evidence.map((evidence, i) => <EvidenceQuote key={`${i}-${evidence.text}`} evidence={evidence} />)
          ) : (
            <p className="text-muted-foreground text-[13px]">
              The extracted text doesn't mention work authorization or sponsorship.
            </p>
          )}
          <p className="text-muted-foreground flex gap-2 pt-1 text-xs leading-snug">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            Informational, not legal advice. Confirm sponsorship, CPT, and OPT eligibility with the employer or your designated
            school official.
          </p>
        </CardContent>
      </Card>

      {authorization.assessment && (
        <div className="space-y-2">
          <h3 className="text-[15px] font-medium">Work authorization details</h3>
          <AuthorizationDetails assessment={authorization.assessment} />
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[15px] font-medium">Requirements breakdown</h3>
          <span className="text-muted-foreground text-xs">
            {stated} of {rows.length} stated
          </span>
        </div>
        <Card className="divide-y px-4">
          {rows.map((row) => (
            <InsightRow
              key={row.key}
              icon={row.icon}
              tone={row.value ? 'violet' : 'neutral'}
              title={row.title}
              subtitle={row.value ?? 'The posting does not say.'}
              pill={<LevelPill kind={row.level} />}
            >
              <EvidenceList evidence={row.field.evidence} method={row.field.method} />
            </InsightRow>
          ))}
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Required qualifications</CardTitle>
          <Badge variant="violet" className="ml-auto">
            {required.length}
          </Badge>
        </CardHeader>
        <CardContent>
          <QualificationList items={required} empty="The posting has no clearly labelled requirements section." />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preferred qualifications</CardTitle>
          <Badge variant="neutral" className="ml-auto">
            {preferred.length}
          </Badge>
        </CardHeader>
        <CardContent>
          <QualificationList items={preferred} empty="No preferred qualifications listed." />
        </CardContent>
      </Card>
    </>
  )
}
