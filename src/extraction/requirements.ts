import type { TextBlock } from '@/domain/job'
import { AUTHORIZATION_CUE, CANDIDATE_HINT, classifySection, PREFERRED_MARKER, type SectionKind, splitSentences } from './sections'
import { findSkills } from './skills'

// Postings don't always put requirements under a "Requirements" heading. Some use "For you" or
// "You", some use a heading the rules don't know, and some use no heading at all. This module
// reads the wording too, so those requirements are still found, and says when it did.

/** How a block's section was decided. */
export type SectionOrigin =
  /** A heading that names the section ("Requirements", "About you"). */
  | 'heading'
  /** A heading that doesn't say ("For you", "The team", none), read from the wording of its items. */
  | 'wording'

export interface ReadBlock {
  block: TextBlock
  /** The heading the block sits under, including a short line that introduces a list. */
  heading: string | null
  /** The block opens with its own label ("Requirements: …"), which is its heading. */
  labelled: boolean
  section: SectionKind
  origin: SectionOrigin
  /**
   * Sentences that state a requirement in a block that isn't a requirements section
   * ("Candidates must have a bachelor's degree."). Empty for most blocks.
   */
  requirementSentences: string[]
}

const EEO = /equal (?:opportunity|employment)|without regard to|reasonable accommodation|protected veteran|affirmative action|e-?verify/i
const LOGISTICS = /\b(?:apply|applications?|submit|deadline|cover letter|interview process|recruiter)\b/i
const BENEFIT =
  /\b(?:insurance|401\s*\(?k\)?|paid time off|\bPTO\b|vacation|holidays?|parental leave|stipend|equity|stock options|wellness|reimburse|discounts?|perks?|health(?:care)?|dental|vision|relocation (?:assistance|support)|housing|catered|free (?:lunch|meals|drinks|food|coffee|parking)|gym|commuter|retirement|sick (?:leave|days)|mentorship program|learning budget)\b/i

/** Duties start with an action ("Build…", "Partner with…") or "You will…". */
const DUTY_START =
  /^(?:you(?:'|’)?ll|you will)\s+(?!need\b|have\b|bring\b|thrive\b|be (?:able|comfortable|expected to have|required)\b)|^(?:build|design|develop|create|write|implement|own|lead|drive|ship|deliver|collaborate|partner|work (?:with|closely|on|across|alongside)|support|help|assist|analy[sz]e|research|conduct|prepare|present|manage|maintain|monitor|coordinate|contribute|participate|investigate|improve|optimi[sz]e|test|debug|review|document|plan|organi[sz]e|track|report|perform|execute|run|operate|handle|answer|respond|engage|identify|define|evaluate|establish|launch|scale|mentor|learn|gain|get|join|attend|shadow|communicate with|keep|greet|serve|clean|stock|make|take|process|assemble|load|ensure|follow|provide|sell|teach|care for|cook|staff|schedule|inspect|install|repair)\b/i

/** Openings typical of a requirement item ("Experience with…", "Bachelor's degree…"). */
const REQUIREMENT_START =
  /^(?:experience|\d+\+?\s*(?:[-–]\s*\d+\s*)?(?:years?|yrs)|(?:at least|minimum(?: of)?)\s+\d|proficien\w*|fluen\w*|familiar\w*|knowledge|understanding|working knowledge|strong|excellent|solid|exceptional|outstanding|good|great|deep|hands-on|demonstrated|proven|track record|ability|able to|capable|comfortable|bachelor|master|ph\.?\s?d|associate(?:'|’)?s|degree|b\.?\s?s\.?\b|m\.?\s?s\.?\b|ba\b|bs\b|ms\b|currently|pursuing|enrolled|graduating|recent graduate|coursework|background in|certification|certified|licen[sc]e|exposure to|interest in|interested in|passion|passionate|curious|curiosity|eager|motivated|self-\w+|detail|organized|a (?:strong|keen|genuine|deep|passion|degree|bachelor|master|background|track record|desire|willingness)|willing|willingness|must|have|possess|hold an?|authori[sz]ed|eligible|legally|u\.?s\.? citizen|you have|you(?:'|’)?ve|you are|you(?:'|’)?re|you bring|you possess|you can|you know)\b/i

/**
 * Openings that stay requirements even next to benefit words ("Familiarity with healthcare
 * data"). Weaker ones ("Great…", "Excellent…") don't, so "Great health insurance" is a perk.
 */
const STRONG_REQUIREMENT_START =
  /^(?:experience|\d+\+?\s*(?:[-–]\s*\d+\s*)?(?:years?|yrs)|proficien\w*|fluen\w*|familiar\w*|knowledge|understanding|working knowledge|background in|bachelor|master|degree|certification|certified|licen[sc]e|currently|pursuing|enrolled)\b/i

/** Sentences that state a requirement anywhere in a posting. */
const REQUIREMENT_STATEMENT = [
  /\b(?:must|should|will need to) (?:have|be|possess|hold|demonstrate|bring|know|speak)\b/i,
  /\b(?:is|are) (?:required|mandatory|a must)\b|\brequired (?:to have|skills|experience|qualifications)\b/i,
  /^(?:you have|you(?:'|’)?ve (?:got|worked|built|used)|you bring|you possess|you(?:'|’)?ll (?:need|have|bring)|you will (?:need|have|bring)|you should (?:have|be))\b/i,
  /^you(?:'|’)?re (?:a |an )?(?:currently|pursuing|enrolled|graduating|comfortable|proficient|fluent|familiar|able|authori[sz]ed|eligible|experienced|skilled)\b/i,
  /^you are (?:a |an )?(?:currently|pursuing|enrolled|graduating|comfortable|proficient|fluent|familiar|able|authori[sz]ed|eligible|experienced|skilled)\b/i,
  /\b(?:ideal|successful|strong|qualified) (?:candidate|applicant)s? (?:will |should |must |would )?(?:have|has|be|is|possess|bring|demonstrate)\b/i,
  /\b(?:candidates|applicants) (?:will |should |must |need to )?(?:have|be|possess|hold|bring)\b/i,
  /\b\d+\+?\s*(?:[-–]\s*\d+\s*|to \d+\s*)?(?:years?|yrs)\b[^.]{0,40}\bexperience\b|\b(?:at least|minimum(?: of)?) (?:\d+|one|two|three|four|five) years?\b/i,
  /\b(?:bachelor|master|associate)(?:'|’)?s?\b[^.]{0,40}\b(?:degree|in)\b|\bph\.?\s?d\b|\bdegree in\b|\bcurrently (?:enrolled|pursuing)\b|\bpursuing a (?:bachelor|master|degree|ph)/i,
  /\bGPA\b|grade point/i,
]
/** "No experience required", "not required": the opposite of a requirement. */
const NOT_REQUIRED = /\b(?:no|not|isn(?:'|’)?t|aren(?:'|’)?t|without)\b[^.]{0,40}\b(?:required|necessary|needed|a must)\b/i

/** An inline label that opens a requirement paragraph: "Requirements: Python, SQL". */
const REQUIRED_LABEL = /^(?:requirements?|qualifications?|minimum qualifications|basic qualifications|must[- ]haves?|required(?: skills| qualifications)?|what you(?:'|’)?ll need|what you need|skills required|you have)\s*[:–—-]\s*\S/i
const PREFERRED_LABEL = /^(?:nice[- ]to[- ]haves?|preferred(?: qualifications| skills)?|bonus(?: points)?|pluses|desired(?: skills)?)\s*[:–—-]\s*\S/i

/** `skill`: a bare list of skills ("Python and SQL"), a requirement only under a heading about the candidate. */
type ItemKind = 'requirement' | 'skill' | 'duty' | 'benefit' | 'neutral'

/** What one list item or sentence reads like. */
export function readItem(text: string): ItemKind {
  const trimmed = text.trim()
  if (EEO.test(trimmed)) return 'neutral'
  if (DUTY_START.test(trimmed)) return 'duty'
  if (BENEFIT.test(trimmed) && !STRONG_REQUIREMENT_START.test(trimmed)) return 'benefit'
  if (NOT_REQUIRED.test(trimmed)) return 'neutral'
  if (REQUIREMENT_START.test(trimmed) || states(trimmed)) return 'requirement'
  if (trimmed.length <= 80 && findSkills(trimmed).length) return 'skill'
  return 'neutral'
}

/** True when a sentence clearly states a requirement. */
export function statesRequirement(sentence: string): boolean {
  const text = sentence.trim()
  if (EEO.test(text) || NOT_REQUIRED.test(text) || DUTY_START.test(text)) return false
  if (LOGISTICS.test(text) && !/\b(?:must|required)\b[^.]*\b(?:degree|experience|years|authori[sz]ed|eligible)\b/i.test(text)) return false
  if (REQUIRED_LABEL.test(text) || PREFERRED_LABEL.test(text)) return true
  // "Experience with Python is a plus.", "Strong writing skills are essential."
  if (REQUIREMENT_START.test(text) && (PREFERRED_MARKER.test(text) || /\b(?:required|essential|a must|necessary|needed|important|expected)\b/i.test(text))) return true
  return states(text)
}

function states(text: string): boolean {
  return REQUIREMENT_STATEMENT.some((pattern) => pattern.test(text))
}

/** True when a requirement paragraph opens with a "Nice to have:" style label. */
export function hasPreferredLabel(text: string): boolean {
  return PREFERRED_LABEL.test(text.trim())
}

/** A paragraph that opens with its own label: "Requirements: Python and SQL." */
const INLINE_LABEL = /^([A-Z][A-Za-z&'’ /-]{1,40}?)\s*:\s+\S/

/**
 * A short line that introduces what follows, even when the page didn't style it as a heading:
 * a label ending in a colon ("What you bring:", often bolded inside a paragraph with
 * line-break bullets), or a line with no sentence ending right before a list ("For you").
 */
function introduces(blocks: TextBlock[], index: number): boolean {
  const block = blocks[index]
  const next = blocks[index + 1]
  if (!block || block.kind !== 'paragraph' || !next || next.kind === 'heading' || /^[a-z]/.test(block.text)) return false
  if (/:$/.test(block.text)) return block.text.length <= 60
  return next.kind === 'list_item' && block.text.length <= 50 && !/[.!?,;]$/.test(block.text)
}

const normalize = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

/**
 * Decides each block's section from its heading and, where the heading doesn't say, from
 * its wording. Headings that already name a section keep it, so postings with clear
 * headings read exactly as before.
 *
 * @param title The job title. The page's title heading isn't a section heading, so
 *   "Customer Experience Specialist" never makes the text below it read as "experience".
 */
export function readSections(blocks: TextBlock[], title?: string | null): ReadBlock[] {
  const intro = blocks.map((_, index) => introduces(blocks, index))
  const titleKey = normalize(title)

  // Each block's heading, including short lines and inline labels that introduce text.
  const headings: (string | null)[] = []
  const labelled: boolean[] = []
  let implicit: string | null = null
  let implicitListOnly = false
  let lastSection: string | null | undefined
  // A short heading ending in a colon right before a list ("Day to day, you might also:")
  // introduces that list only. Text after the list goes back to the heading before it.
  let colonHeading: { text: string; before: string | null; listEnded: boolean } | null = null
  blocks.forEach((block, index) => {
    if (block.kind === 'heading') {
      colonHeading =
        /:$/.test(block.text) && blocks[index + 1]?.kind === 'list_item'
          ? { text: block.text.replace(/:$/, ''), before: headings.findLast((h) => h !== null) ?? null, listEnded: false }
          : null
    } else if (colonHeading && block.section === colonHeading.text && block.kind !== 'list_item') {
      colonHeading.listEnded = true
    }
    const fromColon = colonHeading?.listEnded && block.section === colonHeading.text
    const section = fromColon ? colonHeading!.before : block.section
    const own = section && normalize(section) !== titleKey ? section : null
    if (block.section !== lastSection || (implicitListOnly && block.kind !== 'list_item')) {
      implicit = null
      lastSection = block.section
    }
    const label = block.kind === 'paragraph' && !intro[index] ? INLINE_LABEL.exec(block.text)?.[1] : undefined
    labelled.push(!!label)
    if (intro[index]) {
      implicit = block.text.replace(/:$/, '')
      // A line before a list introduces just that list; a label before paragraphs (line-break
      // bullets), the paragraphs that follow it.
      implicitListOnly = blocks[index + 1]?.kind === 'list_item'
      headings.push(null)
    } else if (label) {
      // An inline label is the heading of its own paragraph and ends an earlier label's reach.
      implicit = null
      headings.push(label)
    } else {
      headings.push(block.kind === 'heading' ? null : (implicit ?? own))
    }
  })

  const result: ReadBlock[] = blocks.map((block, index) => ({
    block,
    heading: headings[index] ?? null,
    labelled: labelled[index] ?? false,
    section: 'other',
    origin: 'heading',
    requirementSentences: [],
  }))

  // Read each run of consecutive blocks under one heading together.
  let start = 0
  while (start < blocks.length) {
    let end = start
    const opensRun = blocks[start]?.kind !== 'heading' && !intro[start]
    while (
      opensRun &&
      !labelled[start] &&
      end + 1 < blocks.length &&
      blocks[end + 1]?.kind !== 'heading' &&
      !intro[end + 1] &&
      !labelled[end + 1] &&
      headings[end + 1] === headings[start]
    ) end++
    if (opensRun) readRun(result.slice(start, end + 1))
    start = end + 1
  }
  return result
}

function readRun(run: ReadBlock[]) {
  const heading = run[0]?.heading ?? null
  const named = classifySection(heading)
  const hinted = !!heading && CANDIDATE_HINT.test(heading)
  const set = (items: ReadBlock[], section: SectionKind, origin: SectionOrigin) => {
    for (const item of items) Object.assign(item, { section, origin })
  }

  set(run, named, 'heading')
  if (named === 'other' || (named === 'required' && hinted)) {
    // Read the wording of the list items (or the paragraphs, when there's no list).
    const items = run.filter((item) => item.block.kind === 'list_item')
    const voters = items.length ? items : run
    const kinds = voters.map((item) => readItem(item.block.text))
    const count = (kind: ItemKind) => kinds.filter((k) => k === kind).length
    const [requirements, skills, duties, benefits] = [count('requirement'), count('skill'), count('duty'), count('benefit')]
    const n = kinds.length
    if (hinted) {
      // "For you" / "You": the candidate, unless duties or perks outnumber the items
      // worded as requirements. With no telling wording at all, the heading decides.
      const candidate = requirements + skills
      if (candidate > 0 ? candidate >= Math.max(duties, benefits) : duties + benefits === 0) set(run, 'required', 'wording')
      else if (duties >= benefits) set(run, 'responsibilities', 'wording')
      else set(run, 'benefits', 'wording')
    } else if (items.length >= 2) {
      // Any other heading, or none: a list counts as requirements only when most items are
      // worded that way. A bare list of tools ("Tech stack") doesn't say they're required.
      // Only the list is read this way; paragraphs around it keep their heading's section.
      if (requirements * 2 >= n && (requirements + skills) / n >= 0.6 && requirements > duties + benefits) set(items, 'required', 'wording')
      else if (duties / n >= 0.6) set(items, 'responsibilities', 'wording')
      else if (benefits / n >= 0.6) set(items, 'benefits', 'wording')
    }
  }

  // Requirement sentences in paragraphs outside requirement sections ("Candidates must…").
  for (const item of run) {
    if (['required', 'preferred', 'benefits', 'about', 'application'].includes(item.section)) continue
    if (item.section === 'responsibilities' && item.block.kind === 'list_item') continue
    // Work authorization has its own checks (sponsorship and eligibility), so it isn't listed twice.
    item.requirementSentences = splitSentences(item.block.text).filter((sentence) => statesRequirement(sentence) && !AUTHORIZATION_CUE.test(sentence))
  }
}

/**
 * The requirement texts in a block of a requirements section: the whole block, or, for a
 * paragraph with an inline label ("Requirements: X. Y."), each sentence after the label.
 */
export function requirementTexts(read: ReadBlock): string[] {
  if (!read.labelled) return [read.block.text]
  const rest = read.block.text.replace(INLINE_LABEL, (match) => match.slice(-1))
  return splitSentences(rest)
}

/** Where a requirement was found, in words the user can check. */
export function requirementLocation(read: ReadBlock, descriptionLocation: string): string {
  if (read.section === 'required' || read.section === 'preferred') {
    if (read.origin === 'heading') return `Section "${read.heading}"`
    return read.heading
      ? `Section "${read.heading}" (read as requirements from its wording)`
      : `${descriptionLocation} (a list read as requirements from its wording)`
  }
  return read.heading
    ? `Section "${read.heading}" (requirement wording)`
    : `${descriptionLocation} (no requirements heading; read from its wording)`
}
