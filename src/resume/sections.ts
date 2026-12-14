import type { ResumeSection, SectionKind } from '@/domain/resume'

/**
 * Exact heading names per kind, compared after normalizing case, spacing, "&", and a trailing colon.
 * Matching is exact on purpose: a line is only treated as a known heading when the whole line is one
 * of these, so a sentence that mentions "experience" never starts a section.
 */
const HEADINGS: Record<Exclude<SectionKind, 'other'>, string[]> = {
  contact: ['contact', 'contact information', 'contact info', 'contact details'],
  summary: ['summary', 'professional summary', 'career summary', 'profile', 'professional profile', 'objective', 'career objective', 'about me'],
  education: ['education', 'academic background', 'educational background', 'education and training', 'academic history', 'education and certifications'],
  experience: [
    'experience',
    'work experience',
    'professional experience',
    'relevant experience',
    'employment',
    'employment history',
    'work history',
    'career history',
    'internship experience',
    'internships',
  ],
  projects: ['projects', 'personal projects', 'academic projects', 'selected projects', 'technical projects', 'key projects', 'project experience'],
  skills: [
    'skills',
    'technical skills',
    'core skills',
    'key skills',
    'skills and abilities',
    'skills summary',
    'technologies',
    'tools and technologies',
    'technical proficiencies',
    'core competencies',
    'competencies',
    'programming languages',
  ],
}

/**
 * Headings that are clearly headings but don't belong to a kind above, or that could mean several things
 * ("Leadership Experience", "Research", "Languages"). They start an `other` section so their text is not
 * absorbed into whatever came before.
 */
const OTHER_HEADINGS = [
  'certifications',
  'certificates',
  'licenses and certifications',
  'awards',
  'honors',
  'honors and awards',
  'awards and honors',
  'achievements',
  'activities',
  'extracurricular activities',
  'leadership',
  'leadership experience',
  'involvement',
  'volunteer experience',
  'volunteering',
  'volunteer work',
  'research',
  'research experience',
  'publications',
  'coursework',
  'relevant coursework',
  'languages',
  'interests',
  'hobbies',
  'references',
  'additional information',
]

const KIND_BY_HEADING = new Map<string, SectionKind>()
for (const [kind, names] of Object.entries(HEADINGS) as [SectionKind, string[]][]) {
  for (const name of names) KIND_BY_HEADING.set(name, kind)
}
for (const name of OTHER_HEADINGS) KIND_BY_HEADING.set(name, 'other')

const MAX_HEADING_CHARS = 40
const MAX_HEADING_WORDS = 5
const MAX_CONTACT_LINES = 8

export function normalizeHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[:\-–—|•·]+\s*$/u, '')
    .replace(/^[\s\-–—|•·]+/u, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function isAllCaps(text: string) {
  const letters = text.replace(/[^A-Za-z]/g, '')
  return letters.length >= 4 && letters === letters.toUpperCase()
}

/**
 * Returns the section kind if the whole line is a heading, otherwise null.
 * `capsHeadings` is true when the resume's recognized headings are written in capitals.
 */
export function headingKind(line: string, capsHeadings = false): SectionKind | null {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > MAX_HEADING_CHARS) return null
  // Sentences and "Label: value" lines are content, not headings.
  if (/[.,;]/.test(trimmed) || /:\s*\S/.test(trimmed)) return null
  const normalized = normalizeHeading(trimmed)
  if (!normalized || normalized.split(' ').length > MAX_HEADING_WORDS) return null
  const known = KIND_BY_HEADING.get(normalized)
  if (known) return known
  // In a resume whose headings are in capitals, another short all-caps line ("RESEARCH POSTERS") is
  // probably a heading too. We don't know what it holds, so it starts an `other` section rather than
  // letting its text join the previous section.
  if (capsHeadings && isAllCaps(trimmed) && normalized.split(' ').length <= 3) return 'other'
  return null
}

const CONTACT_SIGNAL = [
  /[\w.+-]+@[\w-]+\.[\w.-]+/, // email
  /(?:\+?\d[\s().-]?){7,}\d/, // phone
  /\b(?:linkedin\.com|github\.com)\//i,
  /\bhttps?:\/\/\S+/i,
]

function hasContactSignal(line: string) {
  return CONTACT_SIGNAL.some((pattern) => pattern.test(line))
}

function joinLines(lines: string[]) {
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Splits resume text into sections by recognized headings. Conservative by design: anything that can't be
 * confidently classified (an unknown heading, text with no headings, an introduction without contact
 * details) is `other`, never a guess.
 */
export function detectSections(text: string): ResumeSection[] {
  const lines = text.split('\n')
  const sections: ResumeSection[] = []
  let preamble: string[] = []
  let current: { kind: SectionKind; heading: string; lines: string[] } | null = null

  const flush = () => {
    if (current) sections.push({ kind: current.kind, heading: current.heading, text: joinLines(current.lines) })
  }

  for (const line of lines) {
    // The all-caps rule only applies once a recognized heading has shown that style, so a name in
    // capitals at the top is never mistaken for a heading.
    const kind = headingKind(line, current !== null && isAllCaps(current.heading))
    if (kind) {
      flush()
      current = { kind, heading: line.trim().replace(/:\s*$/, ''), lines: [] }
    } else if (current) {
      current.lines.push(line)
    } else {
      preamble.push(line)
    }
  }
  flush()

  preamble = joinLines(preamble) ? joinLines(preamble).split('\n') : []
  if (preamble.length === 0) return sections

  // The top of a resume is usually name and contact details. Only call it contact when it has them,
  // and only up to the last contact line within the first few lines.
  const head = preamble.slice(0, MAX_CONTACT_LINES)
  let lastContact = -1
  head.forEach((line, index) => {
    if (hasContactSignal(line)) lastContact = index
  })
  const intro: ResumeSection[] = []
  if (lastContact >= 0) {
    intro.push({ kind: 'contact', heading: null, text: joinLines(preamble.slice(0, lastContact + 1)) })
    const rest = joinLines(preamble.slice(lastContact + 1))
    if (rest) intro.push({ kind: 'other', heading: null, text: rest })
  } else {
    intro.push({ kind: 'other', heading: null, text: joinLines(preamble) })
  }
  return [...intro, ...sections]
}

/** Kinds found, in order, without repeats. */
export function detectedKinds(sections: ResumeSection[]): SectionKind[] {
  return [...new Set(sections.map((section) => section.kind))]
}
