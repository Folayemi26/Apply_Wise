const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}

/** Academic terms mapped to the months they usually start and end. */
const SEASONS: Record<string, [number, number]> = {
  spring: [1, 5],
  summer: [6, 8],
  fall: [9, 12],
  autumn: [9, 12],
  winter: [12, 12],
}

export const MONTH_NAME = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
/** "May 2027", "Spring 2027", "05/2027", or "2027". */
export const MONTH_YEAR = `(?:(?:${MONTH_NAME}\\.?,?\\s+|(?:spring|summer|fall|autumn|winter)\\s+(?:of\\s+)?)?20\\d{2}|\\d{1,2}\\/20\\d{2})`

const pad = (n: number) => String(n).padStart(2, '0')

function monthIndex(name: string): number | null {
  return MONTHS[name.toLowerCase().replace(/\.$/, '').slice(0, 3)] ?? null
}

export interface MonthRange {
  /** `YYYY-MM` */
  start: string
  /** `YYYY-MM` */
  end: string
}

/** Parses a month/term/year phrase into the range of months it covers. */
export function parseMonthYear(text: string): MonthRange | null {
  const value = text.trim().toLowerCase()
  const numeric = value.match(/^(\d{1,2})\/(20\d{2})$/)
  if (numeric) {
    const month = Number(numeric[1])
    if (month < 1 || month > 12) return null
    return { start: `${numeric[2]}-${pad(month)}`, end: `${numeric[2]}-${pad(month)}` }
  }
  const match = value.match(/^(?:([a-z]+)\.?,?\s+(?:of\s+)?)?(20\d{2})$/)
  if (!match) return null
  const [, word, year] = match
  if (!word) return { start: `${year}-01`, end: `${year}-12` }
  const season = SEASONS[word]
  if (season) return { start: `${year}-${pad(season[0])}`, end: `${year}-${pad(season[1])}` }
  const month = monthIndex(word)
  return month ? { start: `${year}-${pad(month)}`, end: `${year}-${pad(month)}` } : null
}

/** Parses a calendar date. Returns null if the year is missing or ambiguous. */
export function parseDate(text: string): string | null {
  const value = text.trim().replace(/(\d)(st|nd|rd|th)\b/gi, '$1')
  const valid = (y: number, m: number, d: number) => {
    const date = new Date(Date.UTC(y, m - 1, d))
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
  }

  let match = value.match(/^(20\d{2})-(\d{2})-(\d{2})/)
  if (match) return valid(Number(match[1]), Number(match[2]), Number(match[3]))

  match = value.match(/^(\d{1,2})\/(\d{1,2})\/(20\d{2}|\d{2})\b/)
  if (match) {
    const year = match[3]!.length === 2 ? 2000 + Number(match[3]) : Number(match[3])
    return valid(year, Number(match[1]), Number(match[2])) // US month/day order
  }

  match = value.match(new RegExp(`^(${MONTH_NAME})\\.?\\s+(\\d{1,2}),?\\s+(20\\d{2})\\b`, 'i'))
  if (match) {
    const month = monthIndex(match[1]!)
    return month ? valid(Number(match[3]), month, Number(match[2])) : null
  }

  match = value.match(new RegExp(`^(\\d{1,2})\\s+(${MONTH_NAME})\\.?,?\\s+(20\\d{2})\\b`, 'i'))
  if (match) {
    const month = monthIndex(match[2]!)
    return month ? valid(Number(match[3]), month, Number(match[1])) : null
  }
  return null
}

/** Pulls the ISO date out of a structured-data timestamp like `2027-01-31T23:59:59Z`. */
export function isoDatePart(value: string): string | null {
  const match = value.match(/^(20\d{2})-(\d{2})-(\d{2})/)
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null
}
