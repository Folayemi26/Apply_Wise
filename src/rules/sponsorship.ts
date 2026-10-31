// Deterministic sponsorship engine. Classifies only what a sentence states
// explicitly; silence is "not mentioned", never an inferred yes or no.
import type { Evidence } from '@/domain/evidence'
import type { JobExtraction } from '@/domain/job'
import type { AuthField, ProgramStatus, SponsorshipAssessment } from '@/domain/sponsorship'

// Explicit statements that sponsorship is NOT provided.
const PROHIBITS = [
  /\b(?:unable|not able)\s+to\s+(?:provide\s+|offer\s+|take over\s+)?(?:visa\s+|immigration\s+|employment\s+)?sponsor/i,
  /\b(?:will|can|do|does|is|are)\s*(?:not|n['’]t)\s+(?:be able to\s+)?sponsor\b/i,
  /\b(?:will|can|do|does|is|are)\s*(?:not|n['’]t)\s+(?:be able to\s+)?(?:provide|offer|support)\b[^.?]{0,40}\bsponsorship\b/i,
  /\bwithout\s+(?:the\s+need\s+for\s+|requiring\s+)?(?:current\s+or\s+future\s+|now\s+or\s+in\s+the\s+future\s+)?(?:employer\s+|employment\s+|visa\s+|immigration\s+)?sponsorship\b/i,
  /\bno\s+(?:visa\s+|immigration\s+)?sponsorship\b/i,
  /\bnot\s+(?:eligible|available)\s+for\s+(?:visa\s+|immigration\s+)?sponsorship\b/i,
  /\bsponsorship\s+(?:is\s+|will\s+)?(?:not|un)\s*(?:be\s+)?(?:available|provided|offered)\b/i,
  /\bdoes\s+not\s+(?:offer|provide)\s+(?:visa\s+|H-?1B\s+)?sponsorship\b/i,
]

// Explicit statements that sponsorship IS provided.
const OFFERS = [
  /\b(?:visa|H-?1B|immigration|employment)\s+sponsorship\s+(?:is\s+|will\s+be\s+)?(?:available|provided|offered)\b/i,
  /\bsponsorship\s+(?:is\s+|will\s+be\s+)?(?:available|provided|offered)\b/i,
  /\b(?:we|will|can)\s+(?:provide\s+|offer\s+)?sponsor(?:ship)?\b(?!\s+(?:you|this))/i,
  /\bsponsors\s+(?:H-?1B|visas?|work visas?|employment visas?)\b/i,
  /\b(?:offers?|provides?)\s+(?:visa\s+|H-?1B\s+|immigration\s+)sponsorship\b/i,
  /\bopen to (?:visa\s+)?sponsorship\b/i,
]

const CURRENT_AUTH =
  /\b(?:must|need to|required to|should)\s+(?:be\s+)?(?:currently\s+|legally\s+)*(?:authori[sz]ed|eligible|able|permitted)\s+to\s+work\b|\bauthori[sz]ation to work\b[^.]{0,40}\brequired\b|\b(?:current|valid)\s+(?:U\.?S\.?\s+)?work authori[sz]ation\b/i
const CITIZEN = /\b(?:U\.?S\.?|United States|American)\s+citizen(?:s|ship)?\b|\bcitizenship (?:is )?required\b|\bmust be (?:a )?citizen/i
const PERMANENT = /\b(?:lawful(?:ly)?\s+)?permanent residen(?:t|ts|cy)\b|\bgreen card\b|\bpermanent (?:work )?authori[sz]ation\b/i
const REQUIREMENT_CONTEXT = /\bmust\b|\brequired?\b|\bonly\b|\blimited to\b|\brestricted to\b|\bneed to\b/i
const CLEARANCE = /\b(?:security\s+clearance|(?:TS\/SCI|top\s+secret|secret|public trust)\s+clearance|clearance\s+(?:is\s+)?required|clearable)\b/i
const EXPORT_CONTROL = /\bITAR\b|\bexport[- ]control(?:led)?\b|\bU\.?S\.? persons?\b|\bEAR\b/i
const PREFERRED = /\b(?:preferred|a plus|nice to have|bonus|desired)\b/i
const H1B = /\bH-?1B\b/i
const NEGATIVE = /\b(?:not|no|cannot|can['’]t|unable|ineligible|excluded|won['’]t)\b/i
const POSITIVE = /\b(?:accept(?:s|ed)?|eligible|welcome[sd]?|supports?|support(?:ed)?|consider(?:s|ed)?|may apply|encouraged|open to)\b/i

const PROGRAMS = {
  cpt: /\bCPT\b|curricular practical training/i,
  opt: /(?<!STEM[\s-])\bOPT\b(?![\s-]*(?:STEM|extension))|optional practical training/i,
  stemOpt: /\bSTEM[\s-]OPT\b|\bOPT[\s-]STEM\b|STEM extension/i,
} as const

const field = <S extends string>(
  status: S | 'needs_verification',
  evidence: Evidence[] = [],
  method: AuthField<S>['method'] = null,
): AuthField<S> => ({
  status,
  evidence,
  method: evidence.length ? (method ?? 'rule') : method,
})

function programStatus(statements: Evidence[], pattern: RegExp): AuthField<ProgramStatus> {
  const hits = statements.filter((s) => pattern.test(s.text))
  if (!hits.length) return field<ProgramStatus>('not_mentioned')
  const excluded = hits.filter((s) => NEGATIVE.test(s.text))
  const accepted = hits.filter((s) => !NEGATIVE.test(s.text) && POSITIVE.test(s.text))
  if (excluded.length && accepted.length) return field<ProgramStatus>('needs_verification', hits)
  if (excluded.length) return field<ProgramStatus>('excluded', excluded)
  if (accepted.length) return field<ProgramStatus>('accepted', accepted)
  return field<ProgramStatus>('mentioned', hits)
}

/** Questions ask about the applicant; they never state employer policy. */
function isQuestion(evidence: Evidence) {
  return evidence.source === 'application_form' || /\?\s*\*?\s*$/.test(evidence.text)
}

export function assessSponsorship(job: JobExtraction): SponsorshipAssessment {
  const all = job.authorizationStatements
  const statements = all.filter((s) => !isQuestion(s))
  const screeningQuestions = all.filter(isQuestion)
  const matching = (pattern: RegExp) => statements.filter((s) => pattern.test(s.text))

  const prohibits = statements.filter((s) => PROHIBITS.some((p) => p.test(s.text)))
  const offers = statements.filter((s) => !prohibits.includes(s) && OFFERS.some((p) => p.test(s.text)))

  const citizenStatements = matching(CITIZEN).filter((s) => REQUIREMENT_CONTEXT.test(s.text))
  const permanentStatements = matching(PERMANENT).filter((s) => REQUIREMENT_CONTEXT.test(s.text) || CITIZEN.test(s.text))
  const clearanceStatements = matching(CLEARANCE)
  const exportStatements = matching(EXPORT_CONTROL)
  const h1bStatements = matching(H1B)

  const citizenship = citizenStatements.length
    ? field(citizenStatements.some((s) => PERMANENT.test(s.text)) ? 'citizens_or_permanent_residents' : 'citizens_only', citizenStatements)
    : field('not_stated')
  const clearance = clearanceStatements.length
    ? field(clearanceStatements.every((s) => PREFERRED.test(s.text)) ? 'preferred' : 'required', clearanceStatements)
    : field('not_stated')

  const assessment: SponsorshipAssessment = {
    category: 'unclear',
    conflict: false,
    incomplete: !job.ready || job.missing.includes('Job description'),
    categoryEvidence: [],
    currentAuthorization: matching(CURRENT_AUTH).length ? field('required', matching(CURRENT_AUTH)) : field('not_stated'),
    futureSponsorship: prohibits.length && offers.length
      ? field<'permitted' | 'prohibited' | 'unknown'>('needs_verification', [...prohibits, ...offers])
      : prohibits.length
        ? field('prohibited', prohibits)
        : offers.length
          ? field('permitted', offers)
          : field('unknown'),
    citizenship,
    permanentAuthorization: permanentStatements.length ? field('required', permanentStatements) : field('not_stated'),
    cpt: programStatus(statements, PROGRAMS.cpt),
    opt: programStatus(statements, PROGRAMS.opt),
    stemOpt: programStatus(statements, PROGRAMS.stemOpt),
    h1b: !h1bStatements.length
      ? field('not_mentioned')
      : h1bStatements.some((s) => prohibits.includes(s))
        ? field('does_not_sponsor', h1bStatements.filter((s) => prohibits.includes(s)))
        : h1bStatements.some((s) => offers.includes(s))
          ? field('sponsors', h1bStatements.filter((s) => offers.includes(s)))
          : field('mentioned', h1bStatements),
    clearance,
    exportControl: exportStatements.length ? field('required', exportStatements) : field('not_stated'),
    screeningQuestions,
  }

  return withCategory(assessment, prohibits, offers)
}

/** Derives the headline category from explicit statements and restrictions. */
export function withCategory(assessment: SponsorshipAssessment, prohibits: Evidence[], offers: Evidence[]): SponsorshipAssessment {
  const restrictions = [
    assessment.citizenship.status !== 'not_stated' ? assessment.citizenship.evidence : [],
    assessment.permanentAuthorization.status === 'required' ? assessment.permanentAuthorization.evidence : [],
    assessment.clearance.status === 'required' ? assessment.clearance.evidence : [],
    assessment.exportControl.status === 'required' ? assessment.exportControl.evidence : [],
    ...(['cpt', 'opt', 'stemOpt'] as const).map((key) => (assessment[key].status === 'excluded' ? assessment[key].evidence : [])),
  ].flat()

  if (prohibits.length && offers.length) {
    return { ...assessment, category: 'unclear', conflict: true, categoryEvidence: [...prohibits, ...offers] }
  }
  if (prohibits.length) return { ...assessment, category: 'unavailable', categoryEvidence: prohibits }
  if (offers.length) return { ...assessment, category: 'available', categoryEvidence: offers }
  if (restrictions.length) return { ...assessment, category: 'restrictions', categoryEvidence: [...new Set(restrictions)] }
  return { ...assessment, category: 'unclear', categoryEvidence: [] }
}
