import { formatClock, formatGap } from '@/lib/race-progress'

type RaceClockProps = { elapsed: number; gap: number }

export default function RaceClock({ elapsed, gap }: Readonly<RaceClockProps>) {
  return (
    <div className='font-f1 italic tabular-nums'>
      <div className='text-[min(3.8vw,8vh)] leading-tight tracking-[-0.035em] whitespace-nowrap portrait:text-[15vw]'>
        {formatClock(elapsed)}
      </div>
      <div className='min-h-[1lh] text-[min(1.6vw,3.6vh)] portrait:mb-[1vh] portrait:text-[7vw]'>
        {gap > 0 && formatGap(gap)}
      </div>
    </div>
  )
}
