import type { Evidence, Field } from '@/domain/evidence'
import { found, notFound } from '@/domain/evidence'
import type {
  CapturedValue,
  JobExtraction,
  PageSnapshot,
  Qualification,
  QualificationCategory,
  SkillMention,
} from '@/domain/job'
import { hashString } from '@/lib/hash'
import { isoDatePart } from './dates'
import {
  extractDeadline,
  extractDuration,
  extractEducation,
  extractExperience,
  extractGpa,
  extractGraduation,
  extractSalary,
  extractStartDate,
  extractWorkArrangement,
  type Located,
  normalizeEmploymentType,
} from './fields'
import { classifySection, PREFERRED_MARKER, type SectionKind, splitSentences } from './sections'
import { findSkills } from './skills'

/** Work authorization, immigration, and citizenship language. */
export const AUTHORIZATION_CUE =
  /authori[sz]|sponsor|\bvisas?\b|citizen|permanent resident|green card|lawful(?:ly)? permanent|\bCPT\b|\bOPT\b|STEM OPT|H-?1B|work permit|right to work|eligible to work|legally (?:able|eligible|permitted)|clearance|export control|\bITAR\b|\bEAR\b|U\.?S\.? person|immigration|employment eligibility|\bF-?1\b|\bJ-?1\b|\bTN\b visa|\bEAD\b/i

function evidenceFromCaptured(value: CapturedValue): Evidence {
  return { text: value.value, source: value.source, location: value.location }
}

function capturedField(value: CapturedValue | undefined, at: string): Field<string> {
  if (!value) return notFound(at)
  return found(value.value, [evidenceFromCaptured(value)], value.source === 'structured_data' ? 'structured_data' : 'page_layout', at)
}

const categoryPatterns: [QualificationCategory, RegExp][] = [
  ['education', /degree|bachelor|master|ph\.?d|major|enrolled|pursuing|university|college|coursework/i],
  ['graduation', /\bgraduat|class of/i],
  ['gpa', /\bGPA\b|grade point/i],
  ['experience', /\byears?\b[^.]{0,30}experience|experience (?:with|in)|internship experience|prior experience/i],
  ['authorization', AUTHORIZATION_CUE],
]

function categorize(text: string): QualificationCategory[] {
  const categories = categoryPatterns.filter(([, pattern]) => pattern.test(text)).map(([category]) => category)
  if (findSkills(text).length) categories.push('skill')
  return categories.length ? categories : ['other']
}

/**
 * Builds evidence-backed job fields from a page snapshot using deterministic
 * rules only. Anything not found is listed in `missing`.
 */
export function buildJobExtraction(snapshot: PageSnapshot, at = snapshot.capturedAt): JobExtraction {
  const { values, blocks } = snapshot
  const descriptionSource = snapshot.descriptionLocation.startsWith('Structured') ? 'structured_data' : 'job_description'

  // Locate every sentence with its section, so evidence can say where it was found.
  const located: (Located & { section: SectionKind })[] = []
  for (const block of blocks) {
    if (block.kind === 'heading') continue
    const section = classifySection(block.section)
    const location = block.section ? `Section "${block.section}"` : snapshot.descriptionLocation
    for (const sentence of splitSentences(block.text)) {
      const preferred = section === 'preferred' || ((section === 'required') && PREFERRED_MARKER.test(sentence))
      located.push({
        evidence: { text: sentence, source: descriptionSource, location },
        kind: preferred ? 'preferred' : section === 'required' ? 'required' : 'other',
        section,
      })
    }
  }

  const title = capturedField(values.title, at)
  const titleEvidence = title.evidence[0]

  // Qualifications: every item in a requirements or preferred section.
  const qualifications: Qualification[] = []
  for (const block of blocks) {
    if (block.kind === 'heading') continue
    const section = classifySection(block.section)
    if (section !== 'required' && section !== 'preferred') continue
    const kind = section === 'preferred' || PREFERRED_MARKER.test(block.text) ? 'preferred' : 'required'
    const categories = categorize(block.text)
    // Logistics ("Applications are due...") aren't qualifications.
    if (categories[0] === 'other' && /\b(?:apply|applications?|submit|deadline|due)\b/i.test(block.text)) continue
    qualifications.push({
      id: hashString(`${block.section}|${block.text}`),
      text: block.text,
      kind,
      categories,
      evidence: { text: block.text, source: descriptionSource, location: `Section "${block.section}"` },
    })
  }

  // Skills: required/preferred from qualifications, everything else "mentioned".
  const skills = new Map<string, SkillMention>()
  const rank = { required: 0, preferred: 1, mentioned: 2 } as const
  const addSkill = (name: string, kind: SkillMention['kind'], evidence: Evidence) => {
    const existing = skills.get(name)
    if (!existing || rank[kind] < rank[existing.kind]) skills.set(name, { name, kind, evidence })
  }
  for (const q of qualifications) for (const name of findSkills(q.text)) addSkill(name, q.kind, q.evidence)
  for (const s of located) for (const name of findSkills(s.evidence.text)) addSkill(name, 'mentioned', s.evidence)

  const responsibilities = blocks
    .filter((block) => block.kind !== 'heading' && classifySection(block.section) === 'responsibilities')
    .map((block): Evidence => ({ text: block.text, source: descriptionSource, location: `Section "${block.section}"` }))

  // Work authorization statements from the description and visible form questions.
  const authorizationStatements: Evidence[] = located
    .filter((s) => AUTHORIZATION_CUE.test(s.evidence.text))
    .map((s) => s.evidence)
  for (const field of snapshot.form ?? []) {
    const text = [field.label, field.hint].filter(Boolean).join(' ')
    if (AUTHORIZATION_CUE.test(text)) {
      authorizationStatements.push({ text: field.label, source: 'application_form', location: `Application question "${field.label.slice(0, 80)}"` })
    }
  }

  const employmentType = buildEmploymentType(values.employmentType, titleEvidence, at)

  const headerArrangement = [values.workplaceType, values.location].filter((v): v is CapturedValue => !!v).map(evidenceFromCaptured)

  let deadline = extractDeadline(located, at)
  if (deadline.status === 'not_found' && values.validThrough) {
    const iso = isoDatePart(values.validThrough.value)
    if (iso) {
      deadline = found(iso, [{ ...evidenceFromCaptured(values.validThrough), location: 'JobPosting.validThrough (listing expiry date)' }], 'structured_data', at)
    }
  }

  const fields = {
    title,
    company: capturedField(values.company, at),
    jobId: capturedField(values.jobId, at),
    location: capturedField(values.location, at),
    employmentType,
    workArrangement: extractWorkArrangement(located, at, headerArrangement),
    startDate: extractStartDate(located, at, titleEvidence),
    duration: extractDuration(located, at),
    deadline,
    salary: extractSalary(located, at, values.salary ? evidenceFromCaptured(values.salary) : undefined),
    education: extractEducation(located, at),
    graduation: extractGraduation(located, at),
    gpa: extractGpa(located, at),
    experience: extractExperience(located, at),
  }

  const isInternship = /internship|co-op/i.test(fields.employmentType.value ?? '') || /\bintern/i.test(title.value ?? '')
  const labels: [keyof typeof fields, string, boolean][] = [
    ['title', 'Job title', true],
    ['company', 'Company', true],
    ['location', 'Location', true],
    ['employmentType', 'Employment type', true],
    ['workArrangement', 'Work arrangement (remote, hybrid, on-site)', true],
    ['deadline', 'Application deadline', true],
    ['salary', 'Salary or pay range', true],
    ['education', 'Education requirements', true],
    ['startDate', 'Start date', isInternship],
    ['duration', 'Internship duration', isInternship],
  ]
  const missing = labels.filter(([key, , relevant]) => relevant && fields[key].status !== 'found').map(([, label]) => label)
  if (!blocks.some((block) => block.kind !== 'heading')) missing.unshift('Job description')
  if (!qualifications.length) missing.push('Qualifications section')

  return {
    id: hashString(snapshot.canonicalUrl),
    url: snapshot.url,
    canonicalUrl: snapshot.canonicalUrl,
    platform: snapshot.platform,
    extractedAt: at,
    contentHash: hashString(blocks.map((block) => block.text).join('\n')),
    ready: snapshot.ready,
    ...fields,
    responsibilities,
    qualifications,
    skills: [...skills.values()],
    authorizationStatements,
    applicationForm: snapshot.form,
    blocks,
    descriptionLocation: snapshot.descriptionLocation,
    missing,
  }
}

/**
 * Uses the posted employment type, adding "Internship" when only the title
 * says so (Workday's "time type" says Full time for full-time interns).
 */
function buildEmploymentType(captured: CapturedValue | undefined, title: Evidence | undefined, at: string): Field<string> {
  const fromTitle = title ? normalizeEmploymentType(title.text) : null
  const titleIsInternship = fromTitle ? /Internship|Co-op/.test(fromTitle) : false
  if (captured) {
    const normalized = normalizeEmploymentType(captured.value) ?? captured.value
    const method = captured.source === 'structured_data' ? 'structured_data' : 'page_layout'
    if (titleIsInternship && !/Internship|Co-op/.test(normalized)) {
      return found(`${fromTitle}, ${normalized}`, [evidenceFromCaptured(captured), title!], method, at)
    }
    return found(normalized, [evidenceFromCaptured(captured)], method, at)
  }
  return fromTitle && title ? found(fromTitle, [title], 'rule', at) : notFound(at)
}

/** True when the snapshot contains enough to call it a job posting. */
export function looksLikeJobPosting(snapshot: PageSnapshot): boolean {
  const text = snapshot.blocks.map((block) => block.text).join(' ')
  const hasTitle = !!snapshot.values.title
  const jobWords = /responsibilit|qualification|requirement|experience|apply|role|position|intern|salary|benefits/i
  return hasTitle && (snapshot.platform !== 'generic' || (text.length > 300 && jobWords.test(text)))
}
