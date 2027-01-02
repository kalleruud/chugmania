import { useSchedule } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { TournamentSchedule } from '@common/models/tournament'
import { Duration } from 'luxon'
import { twMerge } from 'tailwind-merge'
import TournamentFinish from './TournamentFinish'

const SLOW_FACTOR = 1.1

type Pace = NonNullable<TournamentSchedule['pace']>

function paceColor({ gap, usual }: Pace): string {
  if (gap <= usual) return 'text-up'
  if (gap <= usual * SLOW_FACTOR) return 'text-yellow-500'
  return 'text-red-500'
}

function comparePace({ gap, usual }: Pace) {
  if (Math.round(gap / 1000) === Math.round(usual / 1000)) return 'Som vanlig'
  return gap < usual ? 'Raskere enn vanlig' : 'Tregere enn vanlig'
}

function formatGap(ms: number): string {
  return Duration.fromMillis(ms).toFormat('m:ss')
}

export default function TournamentPace({
  session,
  remaining,
}: Readonly<{ session: string; remaining?: number }>) {
  const schedule = useSchedule(session)
  if (!schedule) return null
  const { pace } = schedule

  return (
    <dl className='flex justify-between gap-4 border-t pt-3 text-sm [&>div:only-child]:ml-auto'>
      {pace && (
        <div>
          <dt className='text-muted-foreground'>{loc.no.tournament.pace}</dt>
          <dd className={twMerge('metric text-2xl', paceColor(pace))}>
            ~{formatGap(pace.gap)}
          </dd>
          <dd className='text-xs text-muted-foreground tabular-nums'>
            {comparePace(pace)} ({formatGap(pace.usual)})
          </dd>
        </div>
      )}
      <TournamentFinish session={session} remaining={remaining} />
    </dl>
  )
}
