// Date helpers. All app dates are "logical" YYYY-MM-DD strings.
// Arithmetic is done in UTC on those strings so DST shifts never skip or repeat a day.

const MS_DAY = 86_400_000

export function toKey(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** Today's logical date: before `dayStartHour` (local time) still counts as yesterday. */
export function logicalToday(dayStartHour: number, now: Date = new Date()): string {
  const shifted = new Date(now.getTime() - dayStartHour * 3_600_000)
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}-${String(shifted.getDate()).padStart(2, '0')}`
}

export function addDays(key: string, n: number): string {
  return toKey(new Date(parseKey(key).getTime() + n * MS_DAY))
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseKey(a).getTime() - parseKey(b).getTime()) / MS_DAY)
}

/** Monday of the week containing `key`. */
export function weekStart(key: string): string {
  const dow = parseKey(key).getUTCDay() // 0 = Sun
  return addDays(key, -((dow + 6) % 7))
}

export function monthKey(key: string): string {
  return key.slice(0, 7)
}

export function monthStart(mk: string): string {
  return `${mk}-01`
}

export function monthEnd(mk: string): string {
  const [y, m] = mk.split('-').map(Number)
  return toKey(new Date(Date.UTC(y, m, 0)))
}

export function rangeDays(from: string, to: string): string[] {
  const out: string[] = []
  if (from > to) return out
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k)
  return out
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function monthName(mk: string): string {
  return MONTHS[Number(mk.slice(5, 7)) - 1]
}

export function fmtLong(key: string): string {
  const d = parseKey(key)
  return `${DOW[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

export function fmtShort(key: string): string {
  const d = parseKey(key)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`
}

export function fmtShortYear(key: string): string {
  const d = parseKey(key)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`
}

export function dowShort(key: string): string {
  return DOW[parseKey(key).getUTCDay()].slice(0, 3)
}

export function relativeLabel(key: string, today: string): string {
  const d = diffDays(today, key)
  if (d === 0) return 'Today'
  if (d === 1) return 'Yesterday'
  return fmtLong(key)
}
