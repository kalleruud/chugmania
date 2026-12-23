import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { TournamentSchedule } from '@common/models/tournament'
import { Duration } from 'luxon'
import { twMerge } from 'tailwind-merge'
import TournamentFinish from './TournamentFinish'

const SLOW_FACTOR = 1.1

type Pace = NonNullable<TournamentSchedule['pace']>

function paceColor({ gap, usual }: Pace): string {
  if (gap <= usual) return 'text-green-500'
  if (gap <= usual * SLOW_FACTOR) return 'text-yellow-500'
  return 'text-red-500'
}

function formatGap(ms: number): string {
  return Duration.fromMillis(ms).toFormat('m:ss')
}

export default function TournamentPace({
  session,
}: Readonly<{ session: string }>) {
  const schedule = useSchedule(session)
  if (!schedule) return null
  const { pace } = schedule

  return (
    <dl className='grid grid-cols-2 gap-4 rounded-sm bg-background-secondary px-4 py-3 text-sm'>
      {pace && (
        <div>
          <dt className='text-muted-foreground'>{loc.no.tournament.pace}</dt>
          <dd
            className={twMerge(
              'font-kh-interface text-lg tabular-nums',
              paceColor(pace)
            )}>
            {formatGap(pace.gap)}
          </dd>
          <dd className='text-xs text-muted-foreground tabular-nums'>
            {loc.no.tournament.usualPace(formatGap(pace.usual))}
          </dd>
        </div>
      )}
      <TournamentFinish session={session} />
    </dl>
  )
}
