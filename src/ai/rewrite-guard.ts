import { findSkills } from '@/skills'

/**
 * Why a reworded line was rejected. Every check compares the suggestion with the original resume line
 * only: nothing in the posting can justify adding a fact to the applicant's resume.
 */
export type RewriteRejection =
  | 'unchanged'
  | 'number' // a number, amount, or percentage the original doesn't have
  | 'skill' // a recognized skill or technology the original doesn't name
  | 'name' // a capitalized name, product, acronym, or credential the original doesn't have
  | 'claim' // leadership, ownership, scope, outcome, or impact wording the original doesn't have
  | 'too_long' // much longer than the original, which usually means added detail
  | 'new_content' // too many new content words for a rewording

export type RewriteCheck = { ok: true } | { ok: false; reason: RewriteRejection }

const NUMBER_WORDS = new Set([
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fifteen', 'twenty',
  'thirty', 'fifty', 'hundred', 'hundreds', 'thousand', 'thousands', 'million', 'millions', 'billion', 'billions',
  'dozen', 'dozens', 'several', 'multiple', 'numerous', 'double', 'twice', 'triple', 'half', 'percent', 'k',
])

/**
 * Word stems that claim leadership, responsibility, scope, outcomes, or measurable impact. A suggestion
 * may only use one when the original line already does. Deliberately broad: a wrongly rejected
 * rewording costs little, an invented claim costs the applicant's credibility.
 */
const CLAIM_STEMS = [
  'lead', 'led', 'manag', 'supervis', 'mentor', 'coach', 'direct', 'own', 'spearhead', 'head', 'oversaw', 'oversee',
  'oversight', 'coordinat', 'orchestrat', 'champion', 'pioneer', 'founded', 'found', 'establish', 'initiat', 'chair',
  'team', 'budget', 'revenue', 'profit', 'cost', 'saving', 'saved', 'increas', 'decreas', 'reduc', 'improv', 'grew',
  'grow', 'growth', 'boost', 'cut', 'doubl', 'tripl', 'maximiz', 'minimiz', 'optimiz', 'accelerat', 'streamlin',
  'transform', 'award', 'certif', 'licens', 'accredit', 'senior', 'principal', 'chief', 'architect', 'launch', 'scal',
  'enterprise', 'company-wide', 'organization-wide', 'cross-functional', 'stakeholder', 'client', 'customer',
  'executive', 'patent', 'publish', 'promot', 'hire', 'hiring', 'recruit', 'train', 'negotiat', 'drove', 'drive',
  'driving', 'deliver', 'achiev', 'exceed', 'success', 'impact', 'result', 'efficien', 'end-to-end', 'independent',
  'sole', 'entire', 'expert', 'advanced', 'proficien', 'strategic', 'strategy', 'key', 'critical', 'major',
  'significant', 'record', 'top', 'best', 'first', 'only', 'production', 'mission',
]

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with', 'by', 'at', 'from', 'into', 'as', 'that',
  'this', 'these', 'those', 'it', 'its', 'their', 'our', 'my', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'which',
  'who', 'while', 'across', 'via', 'per', 'through', 'using', 'use', 'used', 'over', 'than', 'such', 'also', 'both',
])

/** Neutral verbs a rewording may swap in without changing what was done. */
const NEUTRAL_VERBS = new Set([
  'built', 'build', 'developed', 'develop', 'created', 'create', 'designed', 'design', 'implemented', 'implement',
  'wrote', 'written', 'write', 'made', 'make', 'worked', 'work', 'helped', 'help', 'supported', 'support', 'maintained',
  'maintain', 'prepared', 'prepare', 'documented', 'document', 'tested', 'test', 'applied', 'apply', 'contributed',
  'contribute', 'produced', 'produce',
])

const MAX_NEW_CONTENT_WORDS = 3

function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}+#'&./-]*/gu)?.map((word) => word.replace(/[.'/-]+$/, '')) ?? []
}

/** A rough stem so "dashboards" and "dashboard", or "automating" and "automated", compare equal. */
function stem(word: string): string {
  const lower = word.toLowerCase()
  for (const suffix of ['ations', 'ation', 'ings', 'ing', 'edly', 'ed', 'es', 'ly', 's']) {
    if (lower.length > suffix.length + 3 && lower.endsWith(suffix)) return lower.slice(0, -suffix.length)
  }
  return lower
}

const hasClaim = (word: string, stemName: string) => word.toLowerCase().startsWith(stemName)

/**
 * Accepts a rewording only when it keeps the original line's facts: no new numbers, skills, names,
 * credentials, leadership, scope, outcomes, or impact, and not much new content at all. This is a
 * conservative filter on top of the prompt's rules, and accepted rewordings are still shown as
 * suggestions for the applicant to check.
 */
export function checkRewrite(original: string, suggestion: string): RewriteCheck {
  const before = original.trim()
  const after = suggestion.trim()
  const norm = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').replace(/[.\s]+$/, '')
  if (!after || norm(before) === norm(after)) return { ok: false, reason: 'unchanged' }

  const digits = (text: string) => new Set(text.match(/\d+(?:[.,]\d+)?/g) ?? [])
  const originalDigits = digits(before)
  if ([...digits(after)].some((value) => !originalDigits.has(value))) return { ok: false, reason: 'number' }
  for (const symbol of ['%', '$', '€', '£', '¥', '+']) if (after.includes(symbol) && !before.includes(symbol)) return { ok: false, reason: 'number' }

  const beforeWords = words(before)
  const afterWords = words(after)
  const beforeLower = new Set(beforeWords.map((word) => word.toLowerCase()))
  const beforeStems = new Set(beforeWords.map(stem))
  if (afterWords.some((word) => NUMBER_WORDS.has(word.toLowerCase()) && !beforeLower.has(word.toLowerCase()))) {
    return { ok: false, reason: 'number' }
  }

  const originalSkills = new Set(findSkills(before).map((skill) => skill.toLowerCase()))
  if (findSkills(after).some((skill) => !originalSkills.has(skill.toLowerCase()))) return { ok: false, reason: 'skill' }

  // Capitalized words after the first: names, products, employers, acronyms, credentials.
  if (afterWords.slice(1).some((word) => /\p{Lu}/u.test(word) && !beforeLower.has(word.toLowerCase()))) {
    return { ok: false, reason: 'name' }
  }

  for (const word of afterWords) {
    const claim = CLAIM_STEMS.find((stemName) => hasClaim(word, stemName))
    if (claim && !beforeWords.some((original) => hasClaim(original, claim))) return { ok: false, reason: 'claim' }
  }

  if (after.length > before.length * 1.5 + 25) return { ok: false, reason: 'too_long' }

  const added = afterWords.filter((word) => {
    const lower = word.toLowerCase()
    return lower.length > 2 && !STOPWORDS.has(lower) && !NEUTRAL_VERBS.has(lower) && !beforeStems.has(stem(word))
  })
  if (new Set(added.map(stem)).size > MAX_NEW_CONTENT_WORDS) return { ok: false, reason: 'new_content' }

  return { ok: true }
}
