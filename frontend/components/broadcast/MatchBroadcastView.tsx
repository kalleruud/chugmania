import { useActiveEntries } from '@/hooks/useActiveEntries'
import { getMatchRace } from '@/lib/match-broadcast'
import type { MatchBroadcast } from '@common/models/broadcast'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import type { ReactNode } from 'react'
import BroadcastShell from './BroadcastShell'
import MatchContestantLane from './MatchContestantLane'
import RaceClock from './RaceClock'
import RaceProgress from './RaceProgress'
import TrackSpine from './TrackSpine'

type MatchBroadcastViewProps = {
  broadcast: MatchBroadcast
  users: UserInfo[]
  track: Track | undefined
  problem: string | undefined
  actions?: ReactNode
  closeTo: string
}

export default function MatchBroadcastView({
  broadcast,
  users,
  track,
  problem,
  actions,
  closeTo,
}: Readonly<MatchBroadcastViewProps>) {
  const { getNow } = useActiveEntries()
  const { statusLabel, isInProgress, isRunning, clock, gap, contestants } =
    getMatchRace(broadcast, {
      users,
      track,
      isNow: !!getNow('match', broadcast.match.id),
    })
  const [left, right] = contestants

  return (
    <BroadcastShell
      track={track}
      closeTo={closeTo}
      actions={actions}
      footer={<RaceProgress contestants={contestants} />}
      status={isInProgress ? statusLabel : undefined}
      problem={problem}
      isRunning={isRunning}>
      <div className='grid grid-cols-[minmax(0,1fr)_20vw_minmax(0,1fr)] portrait:grid-cols-2 portrait:grid-rows-[auto_1fr]'>
        <MatchContestantLane contestant={left} isRunning={isRunning} />
        <TrackSpine track={track}>
          {!isInProgress && (
            <div className='mt-[2vh] broadcast-title text-[min(1.9vw,3.4vh)] leading-[1.2] text-primary portrait:mt-0 portrait:mb-[1vh] portrait:text-[8vw]'>
              {statusLabel}
            </div>
          )}
          {clock !== undefined && <RaceClock elapsed={clock} gap={gap} />}
        </TrackSpine>
        <MatchContestantLane contestant={right} isRunning={isRunning} />
      </div>
    </BroadcastShell>
  )
}
