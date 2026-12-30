import type { Contestant, Tone } from '@/lib/race-progress'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import ProgressRow from './ProgressRow'
import { toneBackground } from './tones'

const DENSE_SECTORS = 28
const DENSE_LAPS = 3

const legend: { tone: Tone; label: string }[] = [
  { tone: 'regular', label: loc.no.broadcast.sectorTime },
  { tone: 'personal', label: loc.no.broadcast.personalBest },
  { tone: 'best', label: loc.no.broadcast.bestSector },
]

export default function RaceProgress({
  contestants,
}: Readonly<{ contestants: Contestant[] }>) {
  const { laps } = contestants[0].progress
  const isDense =
    laps.length > DENSE_LAPS ||
    laps.length * laps[0].sectors.length > DENSE_SECTORS

  return (
    <div className='portrait:hidden'>
      <div
        className={cn(
          'grid gap-[1.8vh] py-[3vw] pr-[max(9.5vw,env(safe-area-inset-right))] pl-[max(6vw,env(safe-area-inset-left))] [--label-space:3.5vw] wide:gap-[1vh] wide:py-0',
          isDense
            ? '[--lap-gap:0.6vw] [--sector-gap:min(0.16vw,2px)] [--time-size:min(1.4vw,1.9vh)]'
            : '[--lap-gap:1.1vw] [--sector-gap:0.28vw] [--time-size:1.85vw]'
        )}>
        {contestants.map((contestant, i) => (
          <ProgressRow key={i} contestant={contestant} isBelow={i > 0} />
        ))}
      </div>
      <div className='flex justify-center gap-[2em] pt-[1vh] pb-[1.5vh] text-[clamp(12px,1.1vw,22px)] leading-normal text-gray-300 wide:py-[0.5vh]'>
        {legend.map(({ tone, label }) => (
          <span key={tone}>
            <span
              className={cn(
                'mr-[0.5em] inline-block h-[0.5em] w-[1em] rounded-full',
                toneBackground[tone]
              )}
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
