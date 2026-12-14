import type {
  EligibilityRecommendation,
  EligibilityResult,
  RequirementCategory,
  RequirementResult,
  RequirementStatus,
} from '@/domain/eligibility'
import type { Evidence } from '@/domain/evidence'
import type { DegreeLevel, JobExtraction, QualificationCategory, QualificationKind } from '@/domain/job'
import { isProfileEmpty, type Profile, WORK_AUTHORIZATION_LABELS, type WorkAuthorization } from '@/domain/profile'
import type { SponsorshipAssessment } from '@/domain/sponsorship'
import { DEGREE_LABELS, formatGraduationWindow, formatMonth } from '@/lib/format'

const DEGREE_RANK: Record<DegreeLevel, number> = { high_school: 0, associate: 1, bachelor: 2, master: 3, doctorate: 4 }

// Worst first: a combined row takes the first status any part has.
const SEVERITY: RequirementStatus[] = ['not_met', 'potential_gap', 'unknown', 'met']

const CONFIRM = 'Confirm with the employer.'

/** "A", "A or B", "A, B, or C". */
function orList(items: string[]): string {
  return items.length <= 2 ? items.join(' or ') : `${items.slice(0, -1).join(', ')}, or ${items.at(-1)}`
}

function fromProfile(text: string): Evidence {
  return { text, source: 'profile', location: 'Your profile' }
}

/** Whether the posting lists a requirement category as required or preferred (required when unlabelled). */
function kindOf(job: JobExtraction, category: QualificationCategory): QualificationKind {
  return job.qualifications.find((q) => q.categories.includes(category))?.kind ?? 'required'
}

function worst(statuses: RequirementStatus[]): RequirementStatus {
  return SEVERITY.find((status) => statuses.includes(status)) ?? 'unknown'
}

interface Part {
  status: RequirementStatus
  reasoning: string
}

function row(
  id: string,
  category: RequirementCategory,
  label: string,
  kind: QualificationKind,
  parts: Part[],
  evidence: Evidence[],
): RequirementResult {
  let status = worst(parts.map((part) => part.status))
  let reasoning = parts.map((part) => part.reasoning).join(' ')
  // Missing a preferred qualification is a gap, never disqualifying.
  if (kind === 'preferred' && status === 'not_met') {
    status = 'potential_gap'
    reasoning += ' It is listed as preferred, not required.'
  }
  return { id, category, label, kind, status, reasoning, evidence }
}

// --- Academic requirements ---------------------------------------------------

function educationRows(job: JobExtraction, profile: Profile): RequirementResult[] {
  const education = job.education.value
  if (job.education.status !== 'found' || !education) return []
  const kind = kindOf(job, 'education')
  const rows: RequirementResult[] = []

  const parts: Part[] = []
  const profileEvidence: Evidence[] = []
  if (education.levels.length) {
    const minimum = education.levels.reduce((low, level) => (DEGREE_RANK[level] < DEGREE_RANK[low] ? level : low))
    const asked = education.levels.map((level) => DEGREE_LABELS[level]).join(' or ')
    if (!profile.degreeLevel) {
      parts.push({ status: 'unknown', reasoning: `The posting asks for a ${asked} degree. Add your degree to compare.` })
    } else {
      profileEvidence.push(fromProfile(`Degree: ${DEGREE_LABELS[profile.degreeLevel]}`))
      parts.push(
        DEGREE_RANK[profile.degreeLevel] >= DEGREE_RANK[minimum]
          ? { status: 'met', reasoning: `The posting asks for a ${asked} degree; yours is ${DEGREE_LABELS[profile.degreeLevel]}.` }
          : { status: 'not_met', reasoning: `The posting asks for at least a ${DEGREE_LABELS[minimum]} degree; yours is ${DEGREE_LABELS[profile.degreeLevel]}.` },
      )
    }
  }
  if (education.currentlyEnrolled) {
    if (profile.currentlyEnrolled === null) {
      parts.push({ status: 'unknown', reasoning: 'The posting is for current students. Add whether you are enrolled.' })
    } else {
      profileEvidence.push(fromProfile(profile.currentlyEnrolled ? 'Currently enrolled' : 'Not currently enrolled'))
      parts.push(
        profile.currentlyEnrolled
          ? { status: 'met', reasoning: 'The posting is for current students, and you are enrolled.' }
          : { status: 'not_met', reasoning: 'The posting is for current students, but your profile says you are not enrolled.' },
      )
    }
  }
  if (parts.length) rows.push(row('education', 'education', 'Degree', kind, parts, [...job.education.evidence, ...profileEvidence]))

  if (education.fields.length) {
    const asked = orList(education.fields)
    const mine = profile.fieldsOfStudy.map((field) => field.toLowerCase())
    const matches = education.fields.filter((field) =>
      mine.some((own) => own.includes(field.toLowerCase()) || field.toLowerCase().includes(own)),
    )
    const part: Part = !mine.length
      ? { status: 'unknown', reasoning: `The posting names ${asked}. Add your field of study to compare.` }
      : matches.length
        ? { status: 'met', reasoning: `The posting names ${asked}; your field matches ${orList(matches)}.` }
        : {
            status: 'potential_gap',
            reasoning: `The posting names ${asked}, which doesn't match your field. Postings often accept related fields.`,
          }
    const evidence = [...job.education.evidence]
    if (mine.length) evidence.push(fromProfile(`Field of study: ${profile.fieldsOfStudy.join(', ')}`))
    rows.push(row('field_of_study', 'field_of_study', 'Field of study', kind, [part], evidence))
  }
  return rows
}

function graduationRow(job: JobExtraction, profile: Profile): RequirementResult[] {
  const window = job.graduation.value
  if (job.graduation.status !== 'found' || !window) return []
  const asked = formatGraduationWindow(window)
  let part: Part
  if (!profile.graduation) {
    part = { status: 'unknown', reasoning: `The posting's graduation window is ${asked}. Add your graduation date to compare.` }
  } else {
    const mine = formatMonth(profile.graduation)
    const tooEarly = window.earliest !== null && profile.graduation < window.earliest
    const tooLate = window.latest !== null && profile.graduation > window.latest
    part =
      tooEarly || tooLate
        ? { status: 'not_met', reasoning: `You graduate ${mine}, outside the posting's window (${asked}).` }
        : { status: 'met', reasoning: `You graduate ${mine}, within the posting's window (${asked}).` }
  }
  const evidence = [...job.graduation.evidence]
  if (profile.graduation) evidence.push(fromProfile(`Graduation: ${formatMonth(profile.graduation)}`))
  return [row('graduation', 'graduation', 'Graduation window', kindOf(job, 'graduation'), [part], evidence)]
}

function gpaRow(job: JobExtraction, profile: Profile): RequirementResult[] {
  const asked = job.gpa.value
  if (job.gpa.status !== 'found' || !asked) return []
  const minimum = `${asked.minimum.toFixed(1)} / ${asked.scale.toFixed(1)}`
  let part: Part
  if (!profile.gpa) {
    part = { status: 'unknown', reasoning: `The posting asks for a minimum GPA of ${minimum}. Add your GPA to compare.` }
  } else {
    // Compare on the posting's scale, e.g. 4.5/5.0 becomes 3.6/4.0.
    const converted = (profile.gpa.value / profile.gpa.scale) * asked.scale
    const note = profile.gpa.scale === asked.scale ? '' : ` (${converted.toFixed(2)} on the posting's ${asked.scale.toFixed(1)} scale)`
    const mine = `${profile.gpa.value} / ${profile.gpa.scale}${note}`
    part =
      converted + 1e-9 >= asked.minimum
        ? { status: 'met', reasoning: `Your GPA of ${mine} meets the minimum of ${minimum}.` }
        : { status: 'not_met', reasoning: `Your GPA of ${mine} is below the minimum of ${minimum}.` }
  }
  const evidence = [...job.gpa.evidence]
  if (profile.gpa) evidence.push(fromProfile(`GPA: ${profile.gpa.value} / ${profile.gpa.scale}`))
  return [row('gpa', 'gpa', 'GPA', asked.kind, [part], evidence)]
}

function experienceRow(job: JobExtraction, profile: Profile): RequirementResult[] {
  const asked = job.experience.value
  if (job.experience.status !== 'found' || !asked) return []
  const years = (n: number) => `${n} year${n === 1 ? '' : 's'}`
  const part: Part =
    profile.yearsExperience === null
      ? { status: 'unknown', reasoning: `The posting asks for ${years(asked.minYears)}+ of experience. Add yours to compare.` }
      : profile.yearsExperience >= asked.minYears
        ? { status: 'met', reasoning: `You have ${years(profile.yearsExperience)}; the posting asks for ${asked.minYears}+.` }
        : { status: 'not_met', reasoning: `You have ${years(profile.yearsExperience)}; the posting asks for ${asked.minYears}+.` }
  const evidence = [...job.experience.evidence]
  if (profile.yearsExperience !== null) evidence.push(fromProfile(`Experience: ${years(profile.yearsExperience)}`))
  return [row('experience', 'experience', 'Experience', asked.kind, [part], evidence)]
}

/**
 * One row per tier. Postings often list alternatives ("Python, Java, or C++"),
 * so a missing skill is a possible gap, never "doesn't meet".
 */
function skillRows(job: JobExtraction, profile: Profile): RequirementResult[] {
  const mine = new Set(profile.skills.map((skill) => skill.toLowerCase()))
  return (['required', 'preferred'] as const).flatMap((kind) => {
    const mentions = job.skills.filter((skill) => skill.kind === kind)
    if (!mentions.length) return []
    const names = [...new Set(mentions.map((skill) => skill.name))]
    const missing = names.filter((name) => !mine.has(name.toLowerCase()))
    const part: Part = !mine.size
      ? { status: 'unknown', reasoning: `The posting lists ${names.join(', ')}. Add your skills to compare.` }
      : !missing.length
        ? { status: 'met', reasoning: `You list every ${kind} skill: ${names.join(', ')}.` }
        : {
            status: 'potential_gap',
            reasoning: `Not in your profile: ${missing.join(', ')}. Some may be alternatives ("or"), so you may not need all of them.`,
          }
    const evidence = [...new Map(mentions.map((skill) => [skill.evidence.text, skill.evidence])).values()].slice(0, 3)
    if (mine.size) evidence.push(fromProfile(`Skills: ${profile.skills.join(', ')}`))
    const label = kind === 'required' ? 'Required skills' : 'Preferred skills'
    return [row(`skills-${kind}`, 'skills', label, kind, [part], evidence)]
  })
}

// --- Work authorization ---------------------------------------------------------

const F1: WorkAuthorization[] = ['f1_cpt_opt', 'f1_stem_opt']
const NEEDS_SPONSORSHIP: WorkAuthorization[] = ['h1b', 'needs_sponsorship_other']

function hasAuthorizationConstraints(a: SponsorshipAssessment): boolean {
  return (
    a.category !== 'unclear' ||
    a.conflict ||
    [a.currentAuthorization, a.citizenship, a.permanentAuthorization, a.exportControl, a.clearance].some(
      (field) => field.status !== 'not_stated',
    ) ||
    [a.cpt, a.opt, a.stemOpt].some((field) => field.status === 'accepted' || field.status === 'excluded')
  )
}

/**
 * Compares the posting's explicit work authorization statements (rules plus
 * verified AI signals) with the applicant's status. Never infers a policy the
 * posting doesn't state.
 */
function authorizationRows(a: SponsorshipAssessment, profile: Profile): RequirementResult[] {
  const status = profile.workAuthorization
  if (!status) {
    if (!hasAuthorizationConstraints(a)) return []
    const evidence = a.categoryEvidence.length ? a.categoryEvidence : a.currentAuthorization.evidence
    return [
      row('auth-status', 'authorization', 'Work authorization', 'required', [
        { status: 'unknown', reasoning: 'The posting has work authorization requirements. Add your status to compare.' },
      ], evidence),
    ]
  }

  const mine = fromProfile(`Work authorization: ${WORK_AUTHORIZATION_LABELS[status]}`)
  const citizen = status === 'citizen'
  const usPerson = citizen || status === 'permanent_resident'
  const f1 = F1.includes(status)
  const needsSponsorship = NEEDS_SPONSORSHIP.includes(status)
  const rows: RequirementResult[] = []
  const add = (id: string, label: string, part: Part, evidence: Evidence[], kind: QualificationKind = 'required') =>
    rows.push(row(id, 'authorization', label, kind, [part], [...evidence, mine]))

  // Sponsorship only matters for applicants who need it now or later.
  if (f1 || needsSponsorship) {
    const future = a.futureSponsorship
    const h1bRefused = status === 'h1b' && a.h1b.status === 'does_not_sponsor'
    const evidence = [...future.evidence, ...(status === 'h1b' ? a.h1b.evidence : [])]
    let part: Part
    if (future.status === 'prohibited' || h1bRefused) {
      part = needsSponsorship
        ? { status: 'not_met', reasoning: "The posting says it won't sponsor, and your status needs sponsorship." }
        : {
            status: 'potential_gap',
            reasoning: `The posting says it won't sponsor. You may be able to start on CPT or OPT, but would likely need sponsorship later. ${CONFIRM}`,
          }
    } else if (future.status === 'permitted' || (status === 'h1b' && a.h1b.status === 'sponsors')) {
      part = { status: 'met', reasoning: 'The posting says sponsorship is available.' }
    } else if (future.status === 'needs_verification' || a.conflict) {
      part = { status: 'unknown', reasoning: `The posting's sponsorship statements conflict. ${CONFIRM}` }
    } else {
      part = { status: 'unknown', reasoning: `The posting doesn't say whether it sponsors. ${CONFIRM}` }
    }
    add('auth-sponsorship', 'Visa sponsorship', part, evidence)
  }

  const citizenship = a.citizenship
  if (citizenship.status === 'citizens_only') {
    add('auth-citizenship', 'Citizenship', citizen
      ? { status: 'met', reasoning: 'The posting is open to U.S. citizens only, and you are one.' }
      : { status: 'not_met', reasoning: 'The posting is open to U.S. citizens only.' }, citizenship.evidence)
  } else if (citizenship.status === 'citizens_or_permanent_residents') {
    add('auth-citizenship', 'Citizenship', usPerson
      ? { status: 'met', reasoning: 'The posting is open to U.S. citizens and permanent residents, which includes you.' }
      : { status: 'not_met', reasoning: 'The posting is open to U.S. citizens and permanent residents only.' }, citizenship.evidence)
  } else if (citizenship.status === 'needs_verification') {
    add('auth-citizenship', 'Citizenship', { status: 'unknown', reasoning: `The posting's citizenship statements conflict. ${CONFIRM}` }, citizenship.evidence)
  }

  const permanent = a.permanentAuthorization
  if (permanent.status === 'required') {
    const part: Part = usPerson
      ? { status: 'met', reasoning: 'The posting requires permanent work authorization, which you have.' }
      : status === 'no_sponsorship_needed_other'
        ? { status: 'unknown', reasoning: `The posting requires permanent work authorization. Check whether your status counts. ${CONFIRM}` }
        : { status: 'not_met', reasoning: 'The posting requires permanent work authorization, which your status does not provide.' }
    add('auth-permanent', 'Permanent work authorization', part, permanent.evidence)
  }

  const current = a.currentAuthorization
  if (current.status === 'required') {
    const part: Part =
      usPerson || status === 'no_sponsorship_needed_other'
        ? { status: 'met', reasoning: 'The posting requires current U.S. work authorization, which you have.' }
        : status === 'needs_sponsorship_other'
          ? { status: 'not_met', reasoning: 'The posting requires current U.S. work authorization, and your status needs sponsorship.' }
          : f1
            ? { status: 'unknown', reasoning: `The posting requires current work authorization. It depends on whether your CPT or OPT covers the job dates. ${CONFIRM}` }
            : { status: 'unknown', reasoning: `The posting requires current work authorization. An H-1B holder needs a transfer to change employers. ${CONFIRM}` }
    add('auth-current', 'Current work authorization', part, current.evidence)
  }

  // CPT, OPT, and STEM OPT only matter for the program the applicant relies on.
  const programs: [string, string, SponsorshipAssessment['cpt'], boolean][] = [
    ['auth-cpt', 'CPT', a.cpt, status === 'f1_cpt_opt'],
    ['auth-opt', 'OPT', a.opt, f1],
    ['auth-stem-opt', 'STEM OPT', a.stemOpt, status === 'f1_stem_opt'],
  ]
  for (const [id, name, field, relevant] of programs) {
    if (!relevant) continue
    if (field.status === 'excluded') add(id, name, { status: 'not_met', reasoning: `The posting excludes ${name}.` }, field.evidence)
    else if (field.status === 'accepted') add(id, name, { status: 'met', reasoning: `The posting accepts ${name}.` }, field.evidence)
  }

  const exportControl = a.exportControl
  if (exportControl.status === 'required') {
    add('auth-export', 'Export control', usPerson
      ? { status: 'met', reasoning: 'The role is export-controlled, and U.S. citizens and permanent residents qualify.' }
      : {
          status: 'potential_gap',
          reasoning: `The role is export-controlled, which often requires U.S. person status (citizen, permanent resident, or protected individual). ${CONFIRM}`,
        }, exportControl.evidence)
  }

  const clearance = a.clearance
  if (clearance.status === 'required' || clearance.status === 'preferred') {
    add('auth-clearance', 'Security clearance', citizen
      ? { status: 'unknown', reasoning: 'The posting asks for a security clearance. Your profile does not track clearances.' }
      : { status: 'potential_gap', reasoning: 'The posting asks for a security clearance, which generally requires U.S. citizenship.' },
    clearance.evidence, clearance.status === 'preferred' ? 'preferred' : 'required')
  }
  return rows
}

// --- Recommendation ---------------------------------------------------------------

function recommend(profile: Profile, results: RequirementResult[]): EligibilityRecommendation {
  if (isProfileEmpty(profile) || !results.length) return 'insufficient'
  const required = results.filter((result) => result.kind === 'required')
  if (required.some((result) => result.status === 'not_met')) return 'not_met'
  // Nothing required could be checked: too little to say either way.
  if (required.length && required.every((result) => result.status === 'unknown')) return 'insufficient'
  if (results.some((result) => result.status === 'potential_gap') || required.some((result) => result.status === 'unknown')) {
    return 'possible_gaps'
  }
  return 'meets'
}

/**
 * Compares the posting's stated requirements with the applicant profile using
 * deterministic rules only. Only requirements the posting states produce a
 * row, and a missing profile value always yields `unknown`, never a guess.
 */
export function assessEligibility(job: JobExtraction, profile: Profile, sponsorship: SponsorshipAssessment): EligibilityResult {
  const results = [
    ...educationRows(job, profile),
    ...graduationRow(job, profile),
    ...gpaRow(job, profile),
    ...experienceRow(job, profile),
    ...skillRows(job, profile),
    ...authorizationRows(sponsorship, profile),
  ]
  return { results, recommendation: recommend(profile, results) }
}
