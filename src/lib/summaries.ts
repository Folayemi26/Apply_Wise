// Rule-generated summaries built only from extracted job facts. Sponsorship
// status comes from the rule engine in src/rules/sponsorship.ts; applicant
// eligibility belongs to profile matching (M4).
import type { Evidence, Field } from '@/domain/evidence'
import type { FormField, JobExtraction, RequirementLevel } from '@/domain/job'
import { splitSentences } from '@/extraction/sections'
import { CATEGORY_LABELS, type SponsorshipAssessment, type SponsorshipCategory } from '@/domain/sponsorship'
import { assessSponsorship } from '@/rules/sponsorship'
import { ARRANGEMENT_LABELS, formatDate, formatSalary } from './format'

export type SummaryStatus = 'found' | 'needs_verification' | 'not_found'

export interface Summary {
  text: string
  evidence: Evidence[]
  status: SummaryStatus
}

// --- Posting completeness ----------------------------------------------------

/** Core facts a job seeker needs from any posting. */
export const CORE_DETAILS = [
  ['title', 'Job title'],
  ['company', 'Company'],
  ['location', 'Location'],
  ['employmentType', 'Employment type'],
  ['workArrangement', 'Work arrangement'],
  ['deadline', 'Application deadline'],
  ['salary', 'Pay'],
  ['education', 'Education requirements'],
] as const satisfies readonly (readonly [keyof JobExtraction, string])[]

export interface DetailsFound {
  found: number
  total: number
  /** Labels of core details the posting doesn't state (or states ambiguously). */
  missing: string[]
}

/**
 * How complete the posting is: core details found out of `CORE_DETAILS`.
 * This describes the posting, not the applicant.
 */
export function detailsFound(job: JobExtraction): DetailsFound {
  const missing = CORE_DETAILS.filter(([key]) => (job[key] as Field<unknown>).status !== 'found').map(([, label]) => label)
  return { found: CORE_DETAILS.length - missing.length, total: CORE_DETAILS.length, missing }
}

// --- Job brief ---------------------------------------------------------------

const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a')

/** One or two plain sentences composed from found fields only. */
export function composeBrief(job: JobExtraction): Summary & { highlight: string | null } {
  const evidence: Evidence[] = []
  const use = <T>(field: Field<T>) => {
    if (field.status !== 'found' || field.value === null) return null
    evidence.push(...field.evidence.slice(0, 1))
    return field.value
  }

  const title = use(job.title)
  const company = use(job.company)
  if (!title) {
    return { text: 'ApplyWise could not find a job title on this page.', highlight: null, evidence: [], status: 'not_found' }
  }

  const location = use(job.location)
  const arrangement = use(job.workArrangement)
  const type = use(job.employmentType)
  const deadline = use(job.deadline)
  const salary = use(job.salary)

  let first = company ? `${company} is hiring ${article(title)} ${title}` : `This posting is for ${article(title)} ${title}`
  if (location) first += ` in ${location}`
  first += '.'

  // Skip details the title or location already say ("Intern", "(Hybrid)").
  const said = `${title} ${location ?? ''}`.toLowerCase()
  const role = [
    type && !type.split(/,\s*/).every((part) => said.includes(part.toLowerCase().slice(0, 5))) ? type : null,
    arrangement && !said.includes(arrangement.slice(0, 5)) ? ARRANGEMENT_LABELS[arrangement].toLowerCase() : null,
  ].filter(Boolean)
  if (role.length) first += ` ${capitalize(role.join(', '))}.`

  const extras: string[] = []
  if (salary) extras.push(`The posted pay is ${formatSalary(salary)}`)
  if (deadline) extras.push(`applications are due ${formatDate(deadline)}`)
  else if (job.deadline.status === 'needs_verification') extras.push('the deadline needs verification')
  const second = extras.length ? ` ${capitalize(extras.join(', and '))}.` : ''

  return { text: first + second, highlight: title, evidence, status: 'found' }
}

// --- Work authorization ------------------------------------------------------

export type AuthorizationStatus = SponsorshipCategory | 'needs_verification' | 'unable_to_verify'

export const AUTHORIZATION_LABELS: Record<AuthorizationStatus, string> = {
  ...CATEGORY_LABELS,
  unclear: 'Sponsorship not specified',
  needs_verification: 'Needs verification',
  unable_to_verify: 'Unable to verify',
}

export interface AuthorizationSummary {
  status: AuthorizationStatus
  label: string
  description: string
  /** Statements behind the status first, then other authorization language. */
  evidence: Evidence[]
  assessment: SponsorshipAssessment | null
}

/**
 * Headline work authorization status for the popup and Eligibility screen,
 * from the deterministic engine (optionally merged with verified AI signals).
 */
export function authorizationPill(job: JobExtraction | null, assessment = job ? assessSponsorship(job) : null): AuthorizationSummary {
  if (!job || !assessment) {
    return { status: 'unable_to_verify', label: AUTHORIZATION_LABELS.unable_to_verify, description: 'No job has been analyzed.', evidence: [], assessment: null }
  }
  const others = job.authorizationStatements.filter((s) => !assessment.categoryEvidence.includes(s))
  const evidence = [...assessment.categoryEvidence, ...others]
  const summary = (status: AuthorizationStatus, description: string): AuthorizationSummary => ({
    status,
    label: AUTHORIZATION_LABELS[status],
    description,
    evidence,
    assessment,
  })

  if (assessment.conflict) {
    return summary('needs_verification', 'The posting says different things about sponsorship. Ask the employer which applies.')
  }
  switch (assessment.category) {
    case 'available':
      return summary('available', 'The posting explicitly says sponsorship is offered. Confirm the details for this role with the employer.')
    case 'unavailable':
      return summary('unavailable', 'The posting explicitly says the employer will not sponsor.')
    case 'restrictions':
      return summary('restrictions', 'The posting limits who can apply, for example by citizenship, clearance, or CPT/OPT rules, without stating a sponsorship policy.')
  }
  if (assessment.incomplete && !evidence.length) {
    return summary('unable_to_verify', 'The page was incomplete when scanned, so sponsorship language may be missing. Re-analyze the page.')
  }
  return summary(
    'unclear',
    assessment.currentAuthorization.status === 'required'
      ? 'Current work authorization is required, but the posting does not say whether it sponsors. Needs verification.'
      : 'No sponsorship statement was found. Needs verification with the employer.',
  )
}

// --- Popup insight rows ------------------------------------------------------

export type InsightKind = 'requirements' | 'deadline' | 'verify'

export interface Insight extends Summary {
  kind: InsightKind
  title: string
}

export function popupInsights(job: JobExtraction): Insight[] {
  const required = job.qualifications.filter((q) => q.kind === 'required')
  const requiredSkills = job.skills.filter((s) => s.kind === 'required').map((s) => s.name)
  const requirements: Insight = required.length
    ? {
        kind: 'requirements',
        title: `${required.length} required qualification${required.length === 1 ? '' : 's'}`,
        text: requiredSkills.length
          ? listWithMore(requiredSkills, 3)
          : truncate(required[0]!.text, 70),
        evidence: required.slice(0, 3).map((q) => q.evidence),
        status: 'found',
      }
    : {
        kind: 'requirements',
        title: 'No requirements section found',
        text: 'Check the full posting for qualifications.',
        evidence: [],
        status: 'not_found',
      }

  const deadline: Insight =
    job.deadline.status === 'found' && job.deadline.value
      ? {
          kind: 'deadline',
          title: `Apply by ${formatDate(job.deadline.value)}`,
          text: job.deadline.method === 'structured_data' ? 'Listing expiry date from structured data' : 'Deadline stated in the posting',
          evidence: job.deadline.evidence,
          status: 'found',
        }
      : job.deadline.status === 'needs_verification'
        ? {
            kind: 'deadline',
            title: 'Deadline needs verification',
            text: 'A date is mentioned without a year.',
            evidence: job.deadline.evidence,
            status: 'needs_verification',
          }
        : { kind: 'deadline', title: 'No deadline stated', text: 'Apply early or confirm with the employer.', evidence: [], status: 'not_found' }

  const { missing } = detailsFound(job)
  const toVerify = [...new Set([...missing, ...fieldsNeedingVerification(job)])]
  const verify: Insight = toVerify.length
    ? {
        kind: 'verify',
        title: `${toVerify.length} item${toVerify.length === 1 ? '' : 's'} to verify`,
        text: listWithMore(toVerify, 2),
        evidence: [],
        status: 'needs_verification',
      }
    : { kind: 'verify', title: 'Nothing to verify', text: 'All core details are stated on the page.', evidence: [], status: 'found' }

  return [requirements, deadline, verify]
}

function fieldsNeedingVerification(job: JobExtraction): string[] {
  const labels: [keyof JobExtraction, string][] = [
    ['deadline', 'Application deadline'],
    ['workArrangement', 'Work arrangement'],
    ['graduation', 'Graduation window'],
  ]
  return labels.filter(([key]) => (job[key] as Field<unknown>).status === 'needs_verification').map(([, label]) => label)
}

// --- Application checklist ----------------------------------------------------

export type ChecklistKind = 'upload' | 'written' | 'link' | 'authorization' | 'question' | 'assessment' | 'material'

export interface ChecklistItem {
  id: string
  title: string
  kind: ChecklistKind
  requirement: RequirementLevel
  detail: string | null
  evidence: Evidence
}

const LINK_LABEL = /linkedin|github|portfolio|website|personal site|url|link/i
const AUTH_LABEL = /authori[sz]|sponsor|visa|citizen|permanent resident|work permit|right to work/i
const WORD_LIMIT = /(\d{2,4})\s*(?:-|\s)?words?\b/i

const POSTING_MATERIALS: [string, ChecklistKind, RegExp][] = [
  ['Resume', 'upload', /\b(?:resume|résumé|\bCV\b)/i],
  ['Cover letter', 'upload', /\bcover letter\b/i],
  ['Transcript', 'upload', /\btranscripts?\b/i],
  ['Portfolio', 'link', /\bportfolio\b/i],
  ['Writing sample', 'upload', /\bwriting samples?\b/i],
  ['Recommendation letters', 'material', /\b(?:recommendation letters?|letters? of recommendation|references)\b/i],
  ['Personal statement', 'written', /\bpersonal statement\b/i],
  ['Video introduction', 'material', /\bvideo (?:introduction|interview|submission|response)\b/i],
  ['Online assessment', 'assessment', /\b(?:online|coding|technical) (?:assessment|challenge|test)\b|\bHackerRank\b|\bCodeSignal\b/i],
]

function cleanLabel(label: string) {
  return label.replace(/\s*\*\s*$/, '').replace(/\s*\((?:required|optional)\)\s*$/i, '').trim()
}

function fileTypes(accept: string | null) {
  if (!accept) return null
  const types = accept
    .split(',')
    .map((type) => type.trim().replace(/^\./, '').split('/').pop()!.toUpperCase())
    .filter(Boolean)
  return types.length ? types.join(', ') : null
}

function formItem(field: FormField, index: number): ChecklistItem {
  const label = cleanLabel(field.label)
  const words = WORD_LIMIT.exec(`${field.hint ?? ''} ${field.label}`)?.[1]
  const evidence: Evidence = { text: field.label, source: 'application_form', location: `Application question "${label.slice(0, 80)}"` }

  let kind: ChecklistKind = 'question'
  let detail: string | null = field.hint
  if (field.kind === 'file') {
    kind = 'upload'
    detail = fileTypes(field.accept) ? `Accepts ${fileTypes(field.accept)}` : 'File upload'
  } else if (AUTH_LABEL.test(label)) {
    kind = 'authorization'
    detail = field.options.length ? `Answer options: ${field.options.join(' / ')}` : 'Work authorization question'
  } else if (field.kind === 'url' || LINK_LABEL.test(label)) {
    kind = 'link'
    detail = 'Link'
  } else if (field.kind === 'textarea') {
    kind = 'written'
    detail = words ? `${words}-word limit` : field.maxLength ? `${field.maxLength}-character limit` : 'Written response'
  } else if (field.options.length) {
    detail = `Options: ${field.options.slice(0, 4).join(' / ')}`
  }
  return { id: `form-${index}`, title: label, kind, requirement: field.required, detail, evidence }
}

function postingRequirement(sentence: string): RequirementLevel {
  if (/optional|if (?:applicable|available)|encouraged|recommended|welcome|a plus/i.test(sentence)) return 'optional'
  if (/\bmust\b|required|please (?:submit|include|attach|upload|provide)|submit|include/i.test(sentence)) return 'required'
  return 'unknown'
}

/**
 * Application materials from the visible form, plus materials the posting
 * asks for that the form doesn't already cover. No completion state yet.
 */
export function checklistItems(job: JobExtraction): ChecklistItem[] {
  const items = (job.applicationForm ?? []).map(formItem)
  const covered = items.map((item) => item.title.toLowerCase()).join(' | ')

  for (const block of job.blocks) {
    if (block.kind === 'heading') continue
    for (const sentence of splitSentences(block.text)) {
      if (!/\b(?:submit|include|attach|upload|provide|send|apply with|along with|with your|complete)\b/i.test(sentence)) continue
      for (const [title, kind, pattern] of POSTING_MATERIALS) {
        if (!pattern.test(sentence)) continue
        if (pattern.test(covered) || items.some((item) => item.title === title)) continue
        items.push({
          id: `posting-${title}`,
          title,
          kind,
          requirement: postingRequirement(sentence),
          detail: 'Mentioned in the posting',
          evidence: {
            text: sentence,
            source: job.descriptionLocation.startsWith('Structured') ? 'structured_data' : 'job_description',
            location: block.section ? `Section "${block.section}"` : job.descriptionLocation,
          },
        })
      }
    }
  }
  return items
}

// --- helpers -------------------------------------------------------------------

function listWithMore(items: string[], shown: number) {
  return items.length > shown ? `${items.slice(0, shown).join(', ')} +${items.length - shown}` : items.join(', ')
}

function truncate(text: string, length: number) {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
