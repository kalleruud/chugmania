import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { formatEstimatedStart } from '@common/utils/date'

export default function MatchStartTime({ match }: Readonly<{ match: Match }>) {
  const schedule = useSchedule(match.session)
  const startsAt = schedule?.getStart(match.id)
  if (!schedule || !startsAt) return null

  return (
    <time
      dateTime={new Date(startsAt).toISOString()}
      title={loc.no.tournament.estimatedStart}
      className='flex-none text-sm text-muted-foreground tabular-nums'>
      {formatEstimatedStart(startsAt, schedule.now)}
    </time>
  )
}
