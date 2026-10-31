import { BadgeCheck, CalendarClock, FileQuestion, Flag, GraduationCap, KeyRound, Landmark, Lock, ShieldAlert, Stamp } from 'lucide-react'
import type { ReactNode } from 'react'
import { EvidenceList } from '@/components/Evidence'
import { InsightRow, type InsightTone } from '@/components/InsightRow'
import { Badge, type BadgeVariant } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import type { AuthField, SponsorshipAssessment } from '@/domain/sponsorship'

type Display = [label: string, variant: BadgeVariant]

const NEEDS_VERIFICATION: Display = ['Needs verification', 'warning']
const PROGRAM: Record<string, Display> = {
  accepted: ['Accepted', 'success'],
  excluded: ['Excluded', 'destructive'],
  mentioned: ['Mentioned, unclear', 'warning'],
  not_mentioned: ['Not mentioned', 'neutral'],
}

interface Row {
  key: string
  title: string
  icon: ReactNode
  field: AuthField<string>
  display: Record<string, Display>
  /** Shown as the subtitle when the posting is silent. */
  silent: string
}

function rows(a: SponsorshipAssessment): Row[] {
  return [
    {
      key: 'current',
      title: 'Current work authorization',
      icon: <BadgeCheck />,
      field: a.currentAuthorization,
      display: { required: ['Required', 'warning'], not_stated: ['Not stated', 'neutral'] },
      silent: 'The posting does not say whether current authorization is required.',
    },
    {
      key: 'future',
      title: 'Future sponsorship',
      icon: <CalendarClock />,
      field: a.futureSponsorship,
      display: { permitted: ['Offered', 'success'], prohibited: ['Not offered', 'destructive'], unknown: ['Unknown', 'neutral'] },
      silent: 'No statement about sponsoring a visa now or later.',
    },
    {
      key: 'citizenship',
      title: 'Citizenship restriction',
      icon: <Flag />,
      field: a.citizenship,
      display: {
        citizens_only: ['Citizens only', 'destructive'],
        citizens_or_permanent_residents: ['Citizens or permanent residents', 'destructive'],
        not_stated: ['None stated', 'neutral'],
      },
      silent: 'No citizenship requirement found.',
    },
    {
      key: 'permanent',
      title: 'Permanent authorization',
      icon: <Landmark />,
      field: a.permanentAuthorization,
      display: { required: ['Required', 'destructive'], not_stated: ['None stated', 'neutral'] },
      silent: 'No permanent residency (green card) requirement found.',
    },
    { key: 'cpt', title: 'CPT', icon: <GraduationCap />, field: a.cpt, display: PROGRAM, silent: 'CPT is not mentioned. That does not mean it is accepted.' },
    { key: 'opt', title: 'OPT', icon: <GraduationCap />, field: a.opt, display: PROGRAM, silent: 'OPT is not mentioned. That does not mean it is accepted.' },
    { key: 'stem', title: 'STEM OPT', icon: <GraduationCap />, field: a.stemOpt, display: PROGRAM, silent: 'STEM OPT is not mentioned.' },
    {
      key: 'h1b',
      title: 'H-1B',
      icon: <Stamp />,
      field: a.h1b,
      display: {
        sponsors: ['Sponsors', 'success'],
        does_not_sponsor: ['Does not sponsor', 'destructive'],
        mentioned: ['Mentioned, unclear', 'warning'],
        not_mentioned: ['Not mentioned', 'neutral'],
      },
      silent: 'H-1B is not mentioned.',
    },
    {
      key: 'clearance',
      title: 'Security clearance',
      icon: <Lock />,
      field: a.clearance,
      display: { required: ['Required', 'destructive'], preferred: ['Preferred', 'warning'], not_stated: ['None stated', 'neutral'] },
      silent: 'No clearance requirement found.',
    },
    {
      key: 'export',
      title: 'Export control (ITAR/EAR)',
      icon: <KeyRound />,
      field: a.exportControl,
      display: { required: ['Applies', 'destructive'], not_stated: ['None stated', 'neutral'] },
      silent: 'No export control restriction found.',
    },
  ]
}

const TONES: Record<BadgeVariant, InsightTone> = {
  success: 'success',
  destructive: 'warning',
  warning: 'warning',
  neutral: 'neutral',
  violet: 'violet',
  default: 'violet',
  outline: 'neutral',
}

/** Independent work authorization fields, each with its own status and quotes. */
export function AuthorizationDetails({ assessment }: { assessment: SponsorshipAssessment }) {
  return (
    <div className="space-y-4">
      <Card className="divide-y px-4" data-testid="authorization-details">
        {rows(assessment).map((row) => {
          const [label, variant] = row.field.status === 'needs_verification' ? NEEDS_VERIFICATION : (row.display[row.field.status] ?? NEEDS_VERIFICATION)
          return (
            <InsightRow
              key={row.key}
              icon={row.icon}
              tone={row.field.evidence.length ? TONES[variant] : 'neutral'}
              title={row.title}
              subtitle={row.field.evidence.length ? null : row.silent}
              pill={
                <Badge variant={variant} data-testid={`auth-${row.key}`}>
                  {label}
                </Badge>
              }
            >
              <EvidenceList evidence={row.field.evidence} method={row.field.method} />
            </InsightRow>
          )
        })}
      </Card>

      {assessment.screeningQuestions.length > 0 && (
        <Card className="divide-y px-4">
          {assessment.screeningQuestions.map((question, i) => (
            <InsightRow
              key={`${i}-${question.text}`}
              icon={i === 0 ? <FileQuestion /> : <ShieldAlert />}
              tone="violet"
              title={question.text.replace(/\s*\*\s*$/, '')}
              subtitle="Screening question on the application. Answer it truthfully; it is not an employer policy."
            />
          ))}
        </Card>
      )}
    </div>
  )
}
