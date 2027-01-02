import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { formatEstimatedStart } from '@common/utils/date'
import { Clock } from 'lucide-react'

export default function MatchStartTime({ match }: Readonly<{ match: Match }>) {
  const schedule = useSchedule(match.session)
  const startsAt = schedule?.getStart(match.id)
  if (!schedule || !startsAt) return null

  return (
    <time
      dateTime={new Date(startsAt).toISOString()}
      title={loc.no.tournament.estimatedStart}
      className='inline-flex flex-none items-center gap-1 text-sm text-muted-foreground tabular-nums'>
      <Clock aria-hidden className='size-3.5 @max-[300px]/row:hidden' />
      {formatEstimatedStart(startsAt, schedule.now)}
    </time>
  )
}
