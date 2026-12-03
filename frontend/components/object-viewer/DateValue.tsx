import type { DateTime } from 'luxon'
import RelativeDate from '../RelativeDate'

export default function DateValue({
  value,
  dateOnly = false,
}: Readonly<{ value: DateTime; dateOnly?: boolean }>) {
  return <RelativeDate date={value.toJSDate()} dateOnly={dateOnly} />
}
