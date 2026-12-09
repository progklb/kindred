import type { DateQualifier, LifeEvent } from './model'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Accepts "YYYY", "YYYY-MM" or "YYYY-MM-DD" with real month/day ranges. */
export function isValidPartialDate(value: string): boolean {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value)
  if (!m) return false
  const month = m[2] ? Number(m[2]) : undefined
  const day = m[3] ? Number(m[3]) : undefined
  if (month !== undefined && (month < 1 || month > 12)) return false
  if (day !== undefined) {
    const daysInMonth = new Date(Date.UTC(Number(m[1]), month!, 0)).getUTCDate()
    if (day < 1 || day > daysInMonth) return false
  }
  return true
}

/** "1950-03-12" → "12 Mar 1950", "1950-03" → "Mar 1950". */
export function formatPartialDate(value?: string): string {
  if (!value || !isValidPartialDate(value)) return value ?? ''
  const [y, m, d] = value.split('-')
  if (d) return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`
  if (m) return `${MONTHS[Number(m) - 1]} ${y}`
  return y
}

const QUALIFIER_LABEL = { exact: '', about: 'c. ', before: 'bef. ', after: 'aft. ' } as const

export function formatEventDate(event?: LifeEvent): string {
  if (!event?.date) return ''
  return QUALIFIER_LABEL[event.dateQualifier ?? 'exact'] + formatPartialDate(event.date)
}

export function yearOf(event?: LifeEvent): string {
  if (!event?.date) return ''
  const q = event.dateQualifier && event.dateQualifier !== 'exact' ? 'c.' : ''
  return q + event.date.slice(0, 4)
}

/**
 * Turns what people actually type into a partial ISO date.
 * Accepts "1950", "1950-3", "3/1950", "12/3/1950" (day first), "12 Mar 1950", "Mar 1950".
 * Returns undefined when it can't be understood.
 */
export function parseDateInput(raw: string): string | undefined {
  const s = raw.trim()
  if (!s) return undefined
  const pad = (n: string) => n.padStart(2, '0')
  let m: RegExpExecArray | null
  const check = (v: string) => (isValidPartialDate(v) ? v : undefined)

  if ((m = /^(\d{4})(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/.exec(s))) {
    return check([m[1], m[2] && pad(m[2]), m[3] && pad(m[3])].filter(Boolean).join('-'))
  }
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s))) return check(`${m[3]}-${pad(m[2])}-${pad(m[1])}`)
  if ((m = /^(\d{1,2})[-/.](\d{4})$/.exec(s))) return check(`${m[2]}-${pad(m[1])}`)
  if ((m = /^(?:(\d{1,2})\s+)?([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(s))) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m![2].toLowerCase())
    if (mi < 0) return undefined
    return check([m[3], pad(String(mi + 1)), m[1] && pad(m[1])].filter(Boolean).join('-'))
  }
  return undefined
}

const QUALIFIER_WORDS: [RegExp, DateQualifier][] = [
  [/^(about|abt\.?|approx\.?|circa|ca?\.|c\.?|around)\s*/i, 'about'],
  [/^(before|bef\.?)\s*/i, 'before'],
  [/^(after|aft\.?)\s*/i, 'after']
]

/**
 * Like parseDateInput, but also understands a leading "about", "c.", "before",
 * "after" (and common abbreviations), e.g. "about 1925" or "bef. Mar 1900".
 */
export function parseDateWithQualifier(raw: string): { date?: string; qualifier?: DateQualifier } {
  let s = raw.trim()
  let qualifier: DateQualifier | undefined
  for (const [re, q] of QUALIFIER_WORDS) {
    if (re.test(s)) {
      s = s.replace(re, '')
      qualifier = q
      break
    }
  }
  return { date: parseDateInput(s), qualifier }
}
