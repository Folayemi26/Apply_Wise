import type { Evidence } from '@/domain/evidence'
import type { JobExtraction, QualificationKind } from '@/domain/job'
import type { Profile } from '@/domain/profile'
import type { ResumeSection, ResumeSummary, SectionKind } from '@/domain/resume'
import { findSkillMatches } from '@/extraction/skills'
import { formatGraduationWindow, formatMonth } from '@/lib/format'
import { gpaOnScale, graduationPlacement, meetsGpaMinimum } from '@/rules/academic'
import { canonicalSkill } from '@/skills'
import { lineAt, sectionLocation } from './coverage'

export type SuggestionKind = 'contact_only' | 'other_section' | 'other_version' | 'profile' | 'gpa' | 'graduation'
export type SuggestionTier = 'required' | 'preferred'

/**
 * One thing the applicant has already shown ApplyWise (in this version, another version, or the profile)
 * that this version doesn't show well for the posting. Every suggestion quotes its evidence; none of them
 * asks the applicant to claim something ApplyWise has no sign of.
 */
export interface Suggestion {
  id: string
  kind: SuggestionKind
  /** The posting skill, or null for the GPA and graduation details. */
  skill: string | null
  tier: SuggestionTier
  text: string
  /** The posting's line first, then the applicant's own line (resume or profile). */
  evidence: Evidence[]
}

/** A posting skill with no sign in any resume version or the profile. Listed, never suggested. */
export interface NotShownSkill {
  name: string
  tier: SuggestionTier
  evidence: Evidence
}

export interface SuggestionsResult {
  /**
   * `no_text`: the chosen version has no readable text. `nothing_to_compare`: the posting names no required
   * or preferred skills and states no GPA minimum or graduation window. `ready`: suggestions were checked.
   */
  status: 'no_text' | 'nothing_to_compare' | 'ready'
  suggestions: Suggestion[]
  notShown: NotShownSkill[]
  /** True when the profile has no skills, GPA, or graduation date, so those rules couldn't run. */
  profileUnused: boolean
}

interface SkillHit {
  kind: SectionKind
  evidence: Evidence
}

/** Every section of a version that names each skill, in section order. */
function skillHits(resume: Pick<ResumeSummary, 'sections'>, prefix = ''): Map<string, SkillHit[]> {
  const byName = new Map<string, SkillHit[]>()
  for (const section of resume.sections) {
    const location = prefix + sectionLocation(section)
    for (const { name, index } of findSkillMatches(section.text)) {
      const hits = byName.get(name) ?? []
      if (!hits.some((hit) => hit.kind === section.kind)) {
        hits.push({ kind: section.kind, evidence: { text: lineAt(section.text, index), source: 'resume', location } })
      }
      byName.set(name, hits)
    }
  }
  return byName
}

function hasText(resume: Pick<ResumeSummary, 'text' | 'sections'>) {
  return resume.text.trim().length > 0 && resume.sections.some((section: ResumeSection) => section.text.trim().length > 0)
}

const fromProfile = (text: string): Evidence => ({ text, source: 'profile', location: 'Your profile' })

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

/**
 * Whether the text states a `YYYY-MM` month: "May 2028", "May. 2028", "May, 2028", "Sept 2028", "05/2028",
 * "5/2028", "05-2028", "2028-05", or "2028/05".
 */
export function statesMonth(text: string, yearMonth: string): boolean {
  const [year, monthNumber] = yearMonth.split('-')
  const m = Number(monthNumber)
  const full = MONTHS[m - 1]!
  const names = [full, full.slice(0, 3), ...(m === 9 ? ['sept'] : [])]
  const named = new RegExp(`\\b(?:${names.join('|')})\\.?,?\\s+${year}\\b`, 'i')
  const numeric = new RegExp(`(?<![\\d/.-])0?${m}[/.-]${year}\\b|\\b${year}[/-]${monthNumber}(?![\\d/.-])`)
  return named.test(text) || numeric.test(text)
}

/** Whether the text states a GPA at all ("GPA", "CGPA", "Grade point average"). */
export function statesGpa(text: string): boolean {
  return /\b(?:c?gpa|grade point average)\b/i.test(text)
}

function tierOf(kind: QualificationKind | 'mentioned' | undefined): SuggestionTier {
  return kind === 'preferred' ? 'preferred' : 'required'
}

/**
 * Suggestions for one resume version against the scanned posting, using only what the applicant already
 * gave ApplyWise. Each posting skill gets at most one suggestion, checked in this order: named only in
 * contact details; named only under an unrecognized heading; named in another version; listed in the
 * profile. Skills with no sign anywhere go to `notShown` instead. GPA and graduation details are suggested
 * only when the profile meets the posting's minimum or window.
 */
export function suggestImprovements(
  job: Pick<JobExtraction, 'skills' | 'gpa' | 'graduation' | 'qualifications'>,
  resumes: ResumeSummary[],
  selectedId: string,
  profile: Pick<Profile, 'skills' | 'gpa' | 'graduation'>,
): SuggestionsResult {
  const resume = resumes.find((r) => r.id === selectedId)
  const profileUnused = profile.skills.length === 0 && profile.gpa === null && profile.graduation === null
  const result: SuggestionsResult = { status: 'ready', suggestions: [], notShown: [], profileUnused }
  if (!resume || !hasText(resume)) return { ...result, status: 'no_text' }

  // Required first, so a skill listed in both tiers is treated as required.
  const postingSkills = [...job.skills.filter((s) => s.kind === 'required'), ...job.skills.filter((s) => s.kind === 'preferred')]
  const gpa = job.gpa.status === 'found' ? job.gpa.value : null
  const window = job.graduation.status === 'found' ? job.graduation.value : null
  if (!postingSkills.length && !gpa && !window) return { ...result, status: 'nothing_to_compare' }

  const here = skillHits(resume)
  const others = resumes.filter((r) => r.id !== resume.id && hasText(r)).map((r) => ({ name: r.name, hits: skillHits(r, `Version "${r.name}", `) }))
  const mine = new Set(profile.skills.map((entry) => (canonicalSkill(entry) ?? entry).trim().toLowerCase()))
  const seen = new Set<string>()

  for (const { name, kind, evidence: posting } of postingSkills) {
    if (seen.has(name)) continue
    seen.add(name)
    const tier = tierOf(kind)
    const add = (suggestionKind: SuggestionKind, text: string, own: Evidence) =>
      result.suggestions.push({ id: `${suggestionKind}:${name}`, kind: suggestionKind, skill: name, tier, text, evidence: [posting, own] })

    const hits = here.get(name) ?? []
    if (hits.some((hit) => hit.kind !== 'contact' && hit.kind !== 'other')) continue

    const otherHeading = hits.find((hit) => hit.kind === 'other')
    if (otherHeading) {
      const heading = otherHeading.evidence.location.replace(/^Section /, '')
      add('other_section', `${name} appears only under ${heading}. If it fits, consider also listing it in your Skills section so it's easy to find.`, otherHeading.evidence)
      continue
    }
    const contact = hits.find((hit) => hit.kind === 'contact')
    if (contact) {
      add('contact_only', `${name} is detected only in your contact details, such as a link. If you use ${name}, consider naming it in your Skills or Experience section.`, contact.evidence)
      continue
    }

    // Contact details in other versions don't count: a link such as avery.dev/python is no sign of using Python.
    const elsewhere = others
      .map((other) => ({ version: other.name, hits: (other.hits.get(name) ?? []).filter((hit) => hit.kind !== 'contact') }))
      .find((other) => other.hits.length > 0)
    if (elsewhere) {
      const best = elsewhere.hits.find((hit) => hit.kind !== 'other') ?? elsewhere.hits[0]!
      add('other_version', `Your "${elsewhere.version}" version mentions ${name}. If that applies to this role, consider including it in this version too.`, best.evidence)
      continue
    }

    if (mine.has(name.toLowerCase())) {
      add('profile', `Your profile lists ${name}. If you have used it, consider naming it where you used it, such as Experience or Projects.`, fromProfile(`Skills: ${profile.skills.join(', ')}`))
      continue
    }

    result.notShown.push({ name, tier, evidence: posting })
  }

  if (gpa && profile.gpa && meetsGpaMinimum(profile.gpa, gpa) && !statesGpa(resume.text)) {
    const minimum = `${gpa.minimum.toFixed(1)} / ${gpa.scale.toFixed(1)}`
    const converted = profile.gpa.scale === gpa.scale ? '' : `, ${gpaOnScale(profile.gpa, gpa.scale).toFixed(2)} on the posting's scale`
    result.suggestions.push({
      id: 'gpa',
      kind: 'gpa',
      skill: null,
      tier: tierOf(gpa.kind),
      text: `The posting asks for a minimum GPA of ${minimum}. Your profile GPA (${profile.gpa.value} / ${profile.gpa.scale}${converted}) meets it, and this version doesn't state a GPA. Consider adding it to Education.`,
      evidence: [...job.gpa.evidence.slice(0, 1), fromProfile(`GPA: ${profile.gpa.value} / ${profile.gpa.scale}`)],
    })
  }

  if (window && profile.graduation && graduationPlacement(profile.graduation, window) === 'within' && !statesMonth(resume.text, profile.graduation)) {
    const month = formatMonth(profile.graduation)
    result.suggestions.push({
      id: 'graduation',
      kind: 'graduation',
      skill: null,
      tier: tierOf(job.qualifications.find((q) => q.categories.includes('graduation'))?.kind),
      text: `The posting's graduation window is ${formatGraduationWindow(window)}. Your profile's graduation date (${month}) is inside it, and this version doesn't state that month. Consider adding it to Education.`,
      evidence: [...job.graduation.evidence.slice(0, 1), fromProfile(`Graduation: ${month}`)],
    })
  }

  return result
}
