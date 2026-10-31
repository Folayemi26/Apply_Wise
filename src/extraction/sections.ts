export type SectionKind =
  | 'responsibilities'
  | 'required'
  | 'preferred'
  | 'benefits'
  | 'about'
  | 'application'
  | 'other'

// Order matters: "Preferred qualifications" must match preferred before required.
const SECTION_PATTERNS: [SectionKind, RegExp][] = [
  ['preferred', /prefer|nice[- ]to[- ]have|bonus|\bplus\b|desired|desirable|additional qualifications|good to have|stand out/i],
  ['benefits', /benefit|perks|what we offer|compensation|\bpay\b|salary|why (?:join|work)/i],
  ['application', /how to apply|application (?:process|instructions|materials|requirements)|to apply|next steps/i],
  ['responsibilities', /responsibilit|what you(?:'|’)?ll (?:do|work on)|what you will (?:do|work on)|the role|role overview|duties|day[- ]to[- ]day|your impact|in this role|you will|about the (?:role|internship|position|job)|job description|the opportunity|projects?/i],
  ['required', /requirement|qualifications|what you(?:'|’)?ll need|what you need|what we(?:'|’)?re looking for|we are looking for|must[- ]haves?|minimum|basic qualifications|who you are|you have|you are|you might be|ideal candidate|skills|experience|eligibility/i],
  ['about', /about (?:us|the company|the team|[A-Z])|who we are|our (?:mission|team|company|values|story)|equal (?:opportunity|employment)|EEO/i],
]

export function classifySection(heading: string | null): SectionKind {
  if (!heading) return 'other'
  for (const [kind, pattern] of SECTION_PATTERNS) if (pattern.test(heading)) return kind
  return 'other'
}

/** Line-level markers that make an item in a requirements list a preference. */
export const PREFERRED_MARKER = /\b(?:preferred|a plus|is a plus|nice to have|bonus|desired|desirable|ideally|not required)\b/i

/** Splits a block into sentences, keeping short list items intact. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 1)
}
