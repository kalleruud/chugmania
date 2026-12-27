import {
  formatClock,
  type Contestant,
  type LapProgress,
  type Timed,
} from '@/lib/race-progress'
import { cn } from '@/lib/utils'
import FitText from './FitText'
import SectorBar from './SectorBar'
import { toneText } from './tones'

const RIGHT_ALIGNED_SECTORS = 3

type LineTimeProps = { time: Timed; isBelow: boolean; className?: string }

function LineTime({ time, isBelow, className }: Readonly<LineTimeProps>) {
  return (
    <span
      className={cn(
        'absolute left-1/2 -translate-x-1/2 font-f1 text-(length:--time-size) whitespace-nowrap italic tabular-nums',
        isBelow ? 'top-[calc(100%+0.9vw)]' : 'bottom-[calc(100%+0.9vw)]',
        toneText[time.tone],
        className
      )}>
      {formatClock(time.duration)}
    </span>
  )
}

type LapBarProps = {
  lap: LapProgress
  number: number
  isFinal: boolean
  isLatest: boolean
  isBelow: boolean
}

function LapBar({
  lap,
  number,
  isFinal,
  isLatest,
  isBelow,
}: Readonly<LapBarProps>) {
  const firstRightAligned = lap.sectors.length - RIGHT_ALIGNED_SECTORS

  // The text size here decides what 6em means in the container queries below.
  return (
    <div className='@container flex min-w-0 flex-1 items-center gap-(--sector-gap) text-(length:--time-size)'>
      {lap.sectors.map((sector, i) => (
        <SectorBar
          key={i}
          sector={sector}
          number={i + 1}
          lap={number}
          isLabelBelow={isBelow}
          isLabelRightAligned={isFinal && i >= firstRightAligned}
        />
      ))}
      <div className='relative ml-[calc(var(--lap-gap)-var(--sector-gap))] h-[3vw] w-[0.7vw] broadcast-checkered'>
        <LineTime
          time={lap}
          isBelow={isBelow}
          className={cn(
            !isLatest && '@max-[6em]:hidden',
            number === 1 && '@max-[6em]:translate-x-[0.8em]'
          )}
        />
      </div>
    </div>
  )
}

type ProgressRowProps = { contestant: Contestant; isBelow: boolean }

export default function ProgressRow({
  contestant: { name, shortName, progress },
  isBelow,
}: Readonly<ProgressRowProps>) {
  const { chug, laps } = progress
  const latestLap = laps.findLastIndex(({ duration }) => duration !== null)

  return (
    <div
      className={cn(
        'flex items-center gap-(--lap-gap)',
        isBelow ? 'pb-(--label-space)' : 'pt-(--label-space)'
      )}>
      <strong title={name} className='w-[5.5vw] broadcast-title'>
        <FitText className='mr-0 [--fit-max:1.4vw]'>{shortName}</FitText>
      </strong>
      <div className='relative h-[3vw] w-[0.4vw] rounded-full bg-white'>
        <LineTime time={chug} isBelow={isBelow} />
      </div>
      {laps.map((lap, i) => (
        <LapBar
          key={i}
          lap={lap}
          number={i + 1}
          isFinal={i === laps.length - 1}
          isLatest={i === latestLap}
          isBelow={isBelow}
        />
      ))}
    </div>
  )
}
