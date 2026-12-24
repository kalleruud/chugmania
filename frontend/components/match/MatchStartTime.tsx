import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { formatEstimatedStart } from '@common/utils/date'
import { twMerge } from 'tailwind-merge'

export default function MatchStartTime({
  match,
  className,
}: Readonly<{ match: Match; className?: string }>) {
  const schedule = useSchedule(match.session)
  const startsAt = schedule?.getStart(match.id)
  if (!schedule || !startsAt) return null

  return (
    <time
      dateTime={new Date(startsAt).toISOString()}
      title={loc.no.tournament.estimatedStart}
      className={twMerge(
        'flex-none text-sm text-muted-foreground tabular-nums',
        className
      )}>
      {formatEstimatedStart(startsAt, schedule.now)}
    </time>
  )
}
