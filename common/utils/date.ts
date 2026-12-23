import { DateTime } from 'luxon'
import type { SessionStatus } from '../../backend/database/schema'
import loc from '../locale/locales'

export const DEFAULT_LOCALE = 'nb-NO'
export const DEFAULT_ZONE = 'Europe/Oslo'

/**
 * Format a date with full date and year
 * @param input - Date object or ISO string
 * @returns Formatted date (e.g., "mandag 5. januar 2025")
 */
export function formatDateWithYear(input: Date | string): string {
  const dateTime =
    typeof input === 'string'
      ? DateTime.fromISO(input, { zone: DEFAULT_ZONE })
      : DateTime.fromJSDate(input, { zone: DEFAULT_ZONE })

  if (!dateTime.isValid) return ''

  const localized = dateTime.setZone(DEFAULT_ZONE).setLocale(DEFAULT_LOCALE)
  return localized.toFormat('cccc d. MMMM yyyy')
}

/**
 * Format a time for display
 * @param input - Date object or ISO string
 * @returns Formatted time (e.g., "14:30")
 */
export function formatTimeOnly(input: Date | string): string {
  const dateTime =
    typeof input === 'string'
      ? DateTime.fromISO(input, { zone: DEFAULT_ZONE })
      : DateTime.fromJSDate(input, { zone: DEFAULT_ZONE })

  if (!dateTime.isValid) return 'Invalid date: ' + String(input)

  const localized = dateTime.setZone(DEFAULT_ZONE).setLocale(DEFAULT_LOCALE)
  return localized.toFormat('HH:mm')
}

const SOON_MINUTES = 15
const APPROXIMATE_MS = 5 * 60_000

export function formatApproximateTime(timestamp: number): string {
  const rounded = Math.round(timestamp / APPROXIMATE_MS) * APPROXIMATE_MS
  return loc.no.common.approximately(formatTimeOnly(new Date(rounded)))
}

/**
 * Format an estimated start for display
 * @returns Minutes left when it is close (e.g., "om 7 min"), otherwise the time (e.g., "ca. 20:20")
 */
export function formatEstimatedStart(startsAt: number, now: number): string {
  const text = loc.no.common.relativeTime
  const minutes = Math.round((startsAt - now) / 60_000)
  if (minutes < 1) return text.now
  if (minutes <= SOON_MINUTES) return text.future(text.shortMinutes(minutes))
  return formatApproximateTime(startsAt)
}

export function getEndOfDate(date: Date): Date {
  return DateTime.fromJSDate(date)
    .plus({ days: 1 })
    .set({ hour: 3, minute: 59, second: 59, millisecond: 999 })
    .toJSDate()
}

type DatedSession = { date: Date | null; status: SessionStatus }

export function getSessionDate(session: Pick<DatedSession, 'date'>) {
  return new Date(session.date ?? Date.now())
}

export function isOngoing(session: DatedSession) {
  return (
    !isPast(session) && !isUpcoming(session) && session.status !== 'cancelled'
  )
}

export function isPast(session: DatedSession) {
  if (!session.date) return false
  const endDate = DateTime.fromJSDate(getEndOfDate(new Date(session.date)))
  return endDate.diffNow().milliseconds <= 0
}

export function isUpcoming(session: DatedSession) {
  if (!session.date) return true
  const startDate = DateTime.fromJSDate(new Date(session.date))
  return startDate.diffNow().milliseconds > 0
}

function joinUnits(
  first: number,
  firstFormat: (count: number) => string,
  second: number,
  secondFormat: (count: number) => string
): string {
  const text = loc.no.common.relativeTime
  if (second === 0) return firstFormat(first)
  return text.and(firstFormat(first), secondFormat(second))
}

function formatCalendarDistance(from: DateTime, to: DateTime): string {
  const text = loc.no.common.relativeTime
  const { years, months, days } = to
    .startOf('day')
    .diff(from.startOf('day'), ['years', 'months', 'days'])
    .toObject()
  const wholeYears = years ?? 0
  const wholeMonths = months ?? 0
  const wholeDays = Math.round(days ?? 0)

  if (wholeYears > 0) {
    return joinUnits(wholeYears, text.years, wholeMonths, text.months)
  }
  if (wholeMonths > 0) {
    return joinUnits(wholeMonths, text.months, wholeDays, text.days)
  }
  return text.weeks(Math.round(wholeDays / 7))
}

function formatNearbyDay(
  target: DateTime,
  base: DateTime,
  calendarDays: number
): string | undefined {
  const text = loc.no.common.relativeTime
  if (calendarDays === 1) return text.tomorrow
  if (calendarDays === -1) return text.yesterday

  const weekday = target.setLocale(DEFAULT_LOCALE).toFormat('cccc')
  const weeks = Math.round(
    target.startOf('week').diff(base.startOf('week'), 'weeks').weeks
  )
  if (weeks === -1) return text.previousWeekday(weekday)
  if (weeks === 1) return text.nextWeekday(weekday)
  if (weeks !== 0) return undefined
  return calendarDays > 0
    ? text.comingWeekday(weekday)
    : text.pastWeekday(weekday)
}

/**
 * Describe a date relative to now in Norwegian, using calendar days in Oslo
 * @returns Relative text (e.g., "i morgen", "om 3 uker", "for 1 måned og 4 dager siden")
 */
export function formatRelativeTime(
  input: Date | string,
  now: Date = new Date()
): string {
  const text = loc.no.common.relativeTime
  const target = DateTime.fromJSDate(new Date(input), { zone: DEFAULT_ZONE })
  const base = DateTime.fromJSDate(now, { zone: DEFAULT_ZONE })
  const isFuture = target > base
  const wrap = isFuture ? text.future : text.past
  const minutes = Math.abs(target.diff(base, 'minutes').minutes)

  if (minutes < 1) return text.now
  if (minutes < 60) return wrap(text.minutes(Math.min(59, Math.round(minutes))))

  const calendarDays = Math.round(
    target.startOf('day').diff(base.startOf('day'), 'days').days
  )
  if (calendarDays === 0) {
    return wrap(text.hours(Math.max(1, Math.round(minutes / 60))))
  }

  const nearbyDay = formatNearbyDay(target, base, calendarDays)
  if (nearbyDay) return nearbyDay

  const [from, to] = isFuture ? [base, target] : [target, base]
  return wrap(formatCalendarDistance(from, to))
}
