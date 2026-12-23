import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import { formatApproximateTime } from '@common/utils/date'

export default function TournamentFinish({
  session,
}: Readonly<{ session: string }>) {
  const schedule = useSchedule(session)
  if (!schedule) return null

  return (
    <div>
      <dt className='text-muted-foreground'>{loc.no.tournament.finish}</dt>
      <dd className='font-kh-interface text-lg tabular-nums'>
        {formatApproximateTime(schedule.endsAt)}
      </dd>
    </div>
  )
}
