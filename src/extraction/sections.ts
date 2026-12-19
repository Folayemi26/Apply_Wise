export type SectionKind =
  | 'responsibilities'
  | 'required'
  | 'preferred'
  | 'benefits'
  | 'about'
  | 'application'
  | 'other'

const YOU = "you(?:'|’)?ll|you will|you'd|you would"

// Order matters: the first match wins.
// - "Preferred qualifications" must match preferred before required.
// - "What's in it for you" and "Why you'll love working here" are benefits, before any "you" heading reads as the candidate.
// - "What we hope you have" is preferred, before "you have" reads as required.
// - "Requirements for the role" must match required before "the role" reads as responsibilities.
const SECTION_PATTERNS: [SectionKind, RegExp][] = [
  ['preferred', /prefer|nice[- ]to[- ]have|bonus|\bideally\b|\bplus\b|\bpluses\b|desired|desirable|additional qualifications|good to have|stand out|\bhope\b/i],
  ['benefits', /benefit|perks|what we offer|compensation|\bpay\b|salary|why (?:join|work)|why you(?:'|’)?ll love|love (?:working|it) here|in it for you|what you(?:'|’)?ll get|what you get|we offer/i],
  ['application', /how to apply|application (?:process|instructions|materials|requirements)|to apply|next steps/i],
  ['required', /requirement|qualifications|\brequired\b|must[- ]haves?|about you|your (?:background|profile|skills|experience|qualifications|toolkit)|candidate profile/i],
  ['responsibilities', new RegExp(
    `responsibilit|what (?:${YOU}) (?:do|work on|be doing)|the role|role overview|duties|day[- ]to[- ]day|your impact|in this role|` +
      `(?:${YOU}) (?:do|be (?:doing|working|responsible)|work on|build|own|lead|help|support|learn|get to|focus)|about the (?:role|internship|position|job)|` +
      'job description|the opportunity|projects?',
    'i',
  )],
  ['required', new RegExp(
    `what (?:${YOU}|you) (?:need|bring)|(?:${YOU}) (?:need|bring|have)|what you need|you should have|what we(?:'|’)?re looking for|` +
      "we are looking for|who we(?:'|’)?re looking for|what we look for|looking for|minimum|basic qualifications|who you are|you have|you are|" +
      "you might be|is this you|(?:you(?:'|’)?ll|you will|you) thrive|(?:good|great|strong) fit|ideal candidate|to be successful|" +
      "success in this role|what it takes|we(?:'|’)?d love|skills|experience|eligibility|education",
    'i',
  )],
  ['about', /about (?:us|the company|the team)|who we are|our (?:mission|team|company|values|story)|equal (?:opportunity|employment)|EEO/i],
  // "About Acme": a company name. Case-sensitive, so "About you" never lands here.
  ['about', /\bAbout [A-Z]/],
]

/**
 * Headings that address the reader but don't say what follows ("For you", "You"). Their
 * section is read from its wording: usually the candidate, sometimes duties or perks.
 */
export const CANDIDATE_HINT = /^\W*(?:for you|you|about you|the person|our ideal)\W*$/i

export function classifySection(heading: string | null): SectionKind {
  if (!heading) return 'other'
  for (const [kind, pattern] of SECTION_PATTERNS) if (pattern.test(heading)) return kind
  return 'other'
}

/** Work authorization, immigration, and citizenship language. */
export const AUTHORIZATION_CUE =
  /authori[sz]|sponsor|\bvisas?\b|citizen|permanent resident|green card|lawful(?:ly)? permanent|\bCPT\b|\bOPT\b|STEM OPT|H-?1B|work permit|right to work|eligible to work|legally (?:able|eligible|permitted)|clearance|export control|\bITAR\b|\bEAR\b|U\.?S\.? person|immigration|employment eligibility|\bF-?1\b|\bJ-?1\b|\bTN\b visa|\bEAD\b/i

/** Line-level markers that make an item in a requirements list a preference. */
export const PREFERRED_MARKER = /\b(?:preferred|a plus|is a plus|nice to have|bonus|desired|desirable|ideally|not required)\b/i

/** Splits a block into sentences, keeping short list items intact. */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 1)
}
