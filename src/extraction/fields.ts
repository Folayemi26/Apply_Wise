// Deterministic field extractors. Each one scans located sentences and
// returns the value plus the exact sentences it relied on.
import type { Evidence, Field } from '@/domain/evidence'
import { found, notFound } from '@/domain/evidence'
import type {
  DegreeLevel,
  EducationRequirement,
  GraduationWindow,
  QualificationKind,
  Salary,
  WorkArrangement,
} from '@/domain/job'
import { MONTH_NAME, MONTH_YEAR, parseDate, parseMonthYear } from './dates'

/** A sentence from the posting, with where it came from and its section kind. */
export interface Located {
  evidence: Evidence
  kind: QualificationKind | 'other'
}

type Extractor<T> = (sentences: Located[], at: string) => Field<T>

function firstHit<T>(
  sentences: Located[],
  at: string,
  test: (text: string) => T | null | undefined,
): Field<T> {
  for (const sentence of sentences) {
    const value = test(sentence.evidence.text)
    if (value !== null && value !== undefined) return found(value, [sentence.evidence], 'rule', at)
  }
  return notFound(at)
}

// --- Deadline ---------------------------------------------------------------

const DEADLINE_CUE = new RegExp(
  String.raw`(?:apply by|application deadline|deadline(?: to apply| for applications)?|applications? (?:are |will be )?(?:due|close[sd]?|accepted (?:until|through)|must be (?:received|submitted) by)|closing date|submit (?:your )?applications? (?:by|before|no later than)|apply (?:before|no later than))\s*(?:is|:|on|by)?\s*`,
  'i',
)
const DATE_PHRASE = new RegExp(
  String.raw`(${MONTH_NAME}\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+20\d{2})?|\d{1,2}\s+${MONTH_NAME}\.?(?:,?\s+20\d{2})?|20\d{2}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/(?:20)?\d{2})?)`,
  'i',
)

export const extractDeadline: Extractor<string> = (sentences, at) => {
  for (const sentence of sentences) {
    const text = sentence.evidence.text
    const cue = DEADLINE_CUE.exec(text)
    if (!cue) continue
    const phrase = DATE_PHRASE.exec(text.slice(cue.index + cue[0].length, cue.index + cue[0].length + 40))
    if (!phrase) continue
    const iso = parseDate(phrase[1]!)
    // A date without a year cannot be compared reliably.
    return iso
      ? found(iso, [sentence.evidence], 'rule', at)
      : { value: null, status: 'needs_verification', evidence: [sentence.evidence], method: 'rule', extractedAt: at }
  }
  return notFound(at)
}

// --- Salary -----------------------------------------------------------------

const AMOUNT = String.raw`(?:USD|US\$|CA\$|C\$|\$|£|€)\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?\s?[kK]?`
const SALARY_RANGE = new RegExp(`(${AMOUNT})(?:\\s*(?:-|–|—|to)\\s*(${AMOUNT}|\\d{1,3}(?:,\\d{3})*(?:\\.\\d+)?\\s?[kK]?))?`)
const PAY_CUE = /salary|compensation|pay|wage|stipend|hourly|per hour|\/\s?h(?:ou)?r|annual|base|range|rate|OTE/i

function parseAmount(raw: string): number {
  const multiplier = /k\s*$/i.test(raw) ? 1000 : 1
  return Number(raw.replace(/[^\d.]/g, '')) * multiplier
}

function salaryPeriod(text: string): Salary['period'] {
  if (/per hour|\/\s?h(?:ou)?r\b|hourly|an hour/i.test(text)) return 'hour'
  if (/per week|\/\s?w(?:ee)?k\b|weekly/i.test(text)) return 'week'
  if (/per month|\/\s?mo(?:nth)?\b|monthly/i.test(text)) return 'month'
  if (/per year|\/\s?y(?:ea)?r\b|annual|annually|per annum|salary/i.test(text)) return 'year'
  return null
}

export function parseSalary(text: string): Salary | null {
  const match = SALARY_RANGE.exec(text)
  if (!match) return null
  const min = parseAmount(match[1]!)
  const max = match[2] ? parseAmount(match[2]) : null
  if (!min) return null
  return { text: match[0].trim(), min, max, period: salaryPeriod(text) }
}

export function extractSalary(sentences: Located[], at: string, structured?: Evidence): Field<Salary> {
  if (structured) {
    const parsed = parseSalary(structured.text) ?? { text: structured.text, min: null, max: null, period: salaryPeriod(structured.text) }
    return found(parsed, [structured], structured.source === 'structured_data' ? 'structured_data' : 'page_layout', at)
  }
  return firstHit(sentences, at, (text) => (PAY_CUE.test(text) ? parseSalary(text) : null))
}

// --- Start date and duration ------------------------------------------------

const START_CUE = new RegExp(
  String.raw`(?:start(?:ing)? date|(?:internship|program|role|position|co-?op) (?:begins|starts|runs from|will (?:begin|start))|start(?:s|ing)? (?:in|on)|begin(?:s|ning)? (?:in|on))\s*(?:is|:|in|on)?\s*((?:${MONTH_NAME}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+20\d{2})|${MONTH_YEAR}|(?:early|mid|late)[- ]${MONTH_NAME}\.?(?:\s+20\d{2})?|${MONTH_NAME}\.?)`,
  'i',
)
const SEASON = /\b(summer|fall|autumn|spring|winter)\s+(?:of\s+)?(20\d{2})\b/i

export function extractStartDate(sentences: Located[], at: string, title?: Evidence): Field<string> {
  const explicit = firstHit(sentences, at, (text) => START_CUE.exec(text)?.[1]?.trim())
  if (explicit.status === 'found') return explicit
  if (title) {
    const season = SEASON.exec(title.text)
    if (season) return found(`${capitalize(season[1]!)} ${season[2]}`, [title], 'rule', at)
  }
  return firstHit(sentences, at, (text) => {
    const season = SEASON.exec(text)
    return season && /intern|program|co-?op|start/i.test(text) ? `${capitalize(season[1]!)} ${season[2]}` : null
  })
}

const DURATION = /\b(\d{1,2})(?:\s*(?:-|–|to)\s*(\d{1,2}))?[\s-]*(week|month)s?\b/i

export const extractDuration: Extractor<string> = (sentences, at) =>
  firstHit(sentences, at, (text) => {
    if (!/intern|program|co-?op|duration|contract|assignment|summer|lasts?|long/i.test(text)) return null
    const match = DURATION.exec(text)
    if (!match) return null
    const [, from, to, unit] = match
    return to ? `${from}–${to} ${unit}s` : `${from} ${unit}${from === '1' ? '' : 's'}`
  })

// --- GPA ----------------------------------------------------------------------

const GPA_AFTER = /\b(?:GPA|grade point average)\b[^.\d]{0,40}?(\d(?:\.\d{1,2})?)(?:\s*(?:\/|out of)\s*(\d(?:\.\d{1,2})?))?/i
const GPA_BEFORE = /\b(\d\.\d{1,2})(?:\s*\/\s*(\d(?:\.\d{1,2})?))?\s*(?:or (?:higher|above|better|greater)\s*)?(?:\+\s*)?(?:cumulative |overall |minimum |min\.? )?(?:GPA|grade point average)\b/i

export const extractGpa: Extractor<{ minimum: number; scale: number; kind: QualificationKind }> = (sentences, at) =>
  firstHit(sentences, at, (text) => {
    const match = GPA_BEFORE.exec(text) ?? GPA_AFTER.exec(text)
    if (!match) return null
    const minimum = Number(match[1])
    const scale = match[2] ? Number(match[2]) : 4
    if (!(minimum > 0) || minimum > scale) return null
    const kind = sentences.find((s) => s.evidence.text === text)?.kind
    return { minimum, scale, kind: kind === 'preferred' ? 'preferred' : 'required' }
  })

// --- Graduation window ------------------------------------------------------

const MY = `(${MONTH_YEAR})`
const GRAD_PATTERNS: [RegExp, (a: string, b?: string) => GraduationWindow | null][] = [
  [new RegExp(`class of (20\\d{2})`, 'i'), (a) => gradWindow(parseMonthYear(a), parseMonthYear(a))],
  [new RegExp(`between ${MY} and ${MY}`, 'i'), (a, b) => gradWindow(parseMonthYear(a), parseMonthYear(b!))],
  [new RegExp(`${MY}\\s*(?:-|–|—|to|through)\\s*${MY}`, 'i'), (a, b) => gradWindow(parseMonthYear(a), parseMonthYear(b!))],
  [new RegExp(`(?:by|before|no later than|prior to)\\s+${MY}`, 'i'), (a) => gradWindow(null, parseMonthYear(a))],
  [new RegExp(`(?:after|no earlier than|on or after)\\s+${MY}`, 'i'), (a) => gradWindow(parseMonthYear(a), null)],
  [new RegExp(`${MY}\\s+or (?:later|after)`, 'i'), (a) => gradWindow(parseMonthYear(a), null)],
  [new RegExp(`(?:in|of|during|for)\\s+${MY}`, 'i'), (a) => gradWindow(parseMonthYear(a), parseMonthYear(a))],
]

function gradWindow(from: ReturnType<typeof parseMonthYear>, to: ReturnType<typeof parseMonthYear>): GraduationWindow | null {
  if (!from && !to) return null
  return { earliest: from?.start ?? null, latest: to?.end ?? null }
}

export const extractGraduation: Extractor<GraduationWindow> = (sentences, at) =>
  firstHit(sentences, at, (text) => {
    const cue =
      /graduat|class of|degree (?:completion|conferral)|complete (?:your|their) degree|degree\b[^.]{0,120}?\b(?:completed|conferred|awarded|earned)\b/i.exec(
        text,
      )
    if (!cue) return null
    const tail = text.slice(cue.index)
    for (const [pattern, build] of GRAD_PATTERNS) {
      const match = pattern.exec(tail)
      if (match) return build(match[1]!, match[2])
    }
    return null
  })

// --- Education --------------------------------------------------------------

// Words match case-insensitively; acronyms like "BS" or "MS" only in capitals.
const DEGREE_PATTERNS: [DegreeLevel, RegExp[]][] = [
  ['high_school', [/high school (?:diploma|degree|education)/i, /\bGED\b/]],
  ['associate', [/associate'?s? degree/i]],
  [
    'bachelor',
    [/bachelor|undergraduate|(?:4|four)[- ]year (?:college |university )?degree/i, /\b(?:BS|BA|BSc|BEng)\b|\bB\.(?:S|A|Sc)\.?(?!\w)/],
  ],
  ['master', [/master'?s|\bgraduate (?:degree|student|program)/i, /\b(?:MS|MSc|MEng|MBA)\b|\bM\.(?:S|Eng)\.?(?!\w)/]],
  ['doctorate', [/\bph\.?\s?d\b|doctoral|doctorate/i]],
]
const DEGREE_ORDER: DegreeLevel[] = ['high_school', 'associate', 'bachelor', 'master', 'doctorate']
const ENROLLED = /currently (?:enrolled|pursuing|working toward)|pursuing an? |enrolled (?:in|at)|rising (?:sophomore|junior|senior)|returning to (?:school|university)|current (?:student|undergraduate|graduate)|actively enrolled/i
const FIELD_PHRASE = /(?:degree|major(?:ing)?|studies|studying|background|program|coursework)\s+in\s+([^.;:()]{3,140})/i
const FIELD_NOISE = /^(?:related|relevant|similar|equivalent|other|technical|quantitative|field|discipline|area)\b|experience$|\d|\b(?:by|completed?|preferred|required|equivalent|degree)\b/i

function degreeLevels(text: string): DegreeLevel[] {
  return DEGREE_PATTERNS.filter(([, patterns]) => patterns.some((pattern) => pattern.test(text))).map(([level]) => level)
}

export const extractEducation: Extractor<EducationRequirement> = (sentences, at) => {
  const hits = sentences.filter((s) => degreeLevels(s.evidence.text).length > 0 || ENROLLED.test(s.evidence.text))
  if (!hits.length) return notFound(at)

  const levels = new Set<DegreeLevel>()
  const fields = new Set<string>()
  let enrolled = false
  for (const hit of hits) {
    const text = hit.evidence.text
    degreeLevels(text).forEach((level) => levels.add(level))
    if (ENROLLED.test(text)) enrolled = true
    const phrase = FIELD_PHRASE.exec(text)?.[1]
    if (phrase) {
      phrase
        .split(/,|\bor\b|\band\b|\/|;/)
        .map((part) => part.replace(/^\s*(?:a|an|the)\s+/i, '').replace(/\s+(?:field|degree|program)s?\s*$/i, '').trim())
        .filter((part) => part.length > 1 && part.length < 60 && !FIELD_NOISE.test(part))
        .forEach((part) => fields.add(part))
    }
  }
  return found(
    {
      levels: DEGREE_ORDER.filter((level) => levels.has(level)),
      fields: [...fields].slice(0, 10),
      currentlyEnrolled: enrolled,
    },
    hits.slice(0, 4).map((hit) => hit.evidence),
    'rule',
    at,
  )
}

// --- Experience ---------------------------------------------------------------

const YEARS = /\b(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?\+?\s*years?(?:'|’)?\s+(?:of\s+)?(?:[\w/-]+\s+){0,5}?(?:experience|work)/i

export const extractExperience: Extractor<{ minYears: number; kind: QualificationKind }> = (sentences, at) =>
  firstHit(sentences, at, (text) => {
    const match = YEARS.exec(text)
    if (!match) return null
    const kind = sentences.find((s) => s.evidence.text === text)?.kind
    return { minYears: Number(match[1]), kind: kind === 'preferred' ? 'preferred' : 'required' }
  })

// --- Work arrangement and employment type -----------------------------------

const ARRANGEMENTS: [WorkArrangement, RegExp][] = [
  ['hybrid', /\bhybrid\b/i],
  ['remote', /\b(?:fully remote|remote[- ]first|100% remote|remote (?:position|role|opportunity|work)|work (?:from home|remotely)|telecommute|remote)\b/i],
  ['onsite', /\b(?:on-?site|in[- ](?:the )?office|in[- ]person)\b/i],
]

export function arrangementOf(text: string): WorkArrangement | null {
  if (/telecommute/i.test(text)) return 'remote'
  for (const [arrangement, pattern] of ARRANGEMENTS) if (pattern.test(text)) return arrangement
  return null
}

export function extractWorkArrangement(sentences: Located[], at: string, header: Evidence[]): Field<WorkArrangement> {
  for (const evidence of header) {
    const arrangement = arrangementOf(evidence.text)
    if (arrangement) return found(arrangement, [evidence], evidence.source === 'structured_data' ? 'structured_data' : 'page_layout', at)
  }
  const hits = sentences
    .map((s) => ({ s, arrangement: arrangementOf(s.evidence.text) }))
    .filter((hit): hit is { s: Located; arrangement: WorkArrangement } => hit.arrangement !== null)
  if (!hits.length) return notFound(at)
  const distinct = new Set(hits.map((hit) => hit.arrangement))
  if (distinct.size > 1) {
    // Mixed signals ("remote interviews, on-site role") need a human check.
    return { value: null, status: 'needs_verification', evidence: hits.slice(0, 3).map((h) => h.s.evidence), method: 'rule', extractedAt: at }
  }
  return found(hits[0]!.arrangement, hits.slice(0, 2).map((h) => h.s.evidence), 'rule', at)
}

const EMPLOYMENT_TYPES: [string, RegExp][] = [
  ['Internship', /\bintern(?:ship)?s?\b|\bINTERN\b/i],
  ['Co-op', /\bco-?op\b/i],
  ['Part-time', /\bpart[- _]?time\b/i],
  ['Contract', /\bcontract(?:or)?\b|\bCONTRACTOR\b|\btemporary\b|\bTEMPORARY\b/i],
  ['Full-time', /\bfull[- _]?time\b/i],
]

export function normalizeEmploymentType(text: string): string | null {
  const types = EMPLOYMENT_TYPES.filter(([, pattern]) => pattern.test(text)).map(([name]) => name)
  return types.length ? types.join(', ') : null
}

function capitalize(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}
