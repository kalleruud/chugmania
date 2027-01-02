import { useSchedule } from '@/hooks/useSchedule'
import { formatApproximateTime } from '@common/utils/date'

export default function TournamentFinish({
  session,
  remaining,
}: Readonly<{ session: string; remaining?: number }>) {
  const schedule = useSchedule(session)
  if (!schedule) return null

  return (
    <div className='last:text-right'>
      <dt className='text-muted-foreground'>Estimert slutt</dt>
      <dd className='metric text-2xl tabular-nums'>
        {formatApproximateTime(schedule.endsAt)}
      </dd>
      {remaining !== undefined && (
        <dd className='text-xs text-muted-foreground'>
          {remaining} {remaining === 1 ? 'match' : 'matcher'} igjen
        </dd>
      )}
    </div>
  )
}
