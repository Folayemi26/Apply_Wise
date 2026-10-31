import type { DegreeLevel, GraduationWindow, Salary, WorkArrangement } from '@/domain/job'

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, day ?? 1)).toLocaleDateString(undefined, {
    timeZone: 'UTC',
    month: 'short',
    day: day ? 'numeric' : undefined,
    year: 'numeric',
  })
}

export function formatMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1, 1)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', year: 'numeric' })
}

export function formatGraduationWindow({ earliest, latest }: GraduationWindow): string {
  if (earliest && latest) return earliest === latest ? formatMonth(earliest) : `${formatMonth(earliest)} – ${formatMonth(latest)}`
  if (latest) return `By ${formatMonth(latest)}`
  if (earliest) return `${formatMonth(earliest)} or later`
  return 'Unspecified'
}

const PERIOD: Record<NonNullable<Salary['period']>, string> = { hour: 'per hour', week: 'per week', month: 'per month', year: 'per year' }

export function formatSalary(salary: Salary): string {
  return salary.period && !salary.text.includes('per') ? `${salary.text} ${PERIOD[salary.period]}` : salary.text
}

export const DEGREE_LABELS: Record<DegreeLevel, string> = {
  high_school: 'High school',
  associate: "Associate's",
  bachelor: "Bachelor's",
  master: "Master's",
  doctorate: 'PhD',
}

export const ARRANGEMENT_LABELS: Record<WorkArrangement, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' }

export function relativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}
