import type { MatchContestant, Standing } from '@/lib/match-broadcast'
import { formatClock } from '@/lib/race-progress'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import FitText from './FitText'
import { toneText } from './tones'

const NON_BREAKING_SPACE = '\u00a0'

const dimming: Partial<Record<Standing, string>> = {
  trailing: 'opacity-66 filter-[grayscale(1)_brightness(2)]',
  loser: 'opacity-40 filter-[grayscale(1)_brightness(3)]',
  cancelled: 'opacity-40 filter-[grayscale(1)_brightness(3)]',
}

type MatchContestantLaneProps = {
  contestant: MatchContestant
  isRunning: boolean
}

export default function MatchContestantLane({
  contestant,
  isRunning,
}: Readonly<MatchContestantLaneProps>) {
  const { firstName, lastName, standing, total } = contestant
  const isWinner = standing === 'winner'
  const hasResult = isWinner || standing === 'loser'

  return (
    <section
      className={cn(
        'flex flex-col items-center justify-evenly px-[2vw] pt-[7vh] text-center',
        'portrait:justify-start portrait:gap-[1.5vh] portrait:px-[3vw] portrait:pt-[max(13vh,5.5rem)]',
        'transition-[translate,filter,opacity] duration-450 ease-[ease] motion-reduce:transition-none',
        standing && dimming[standing],
        isRunning && standing === 'leading' && '-translate-y-[2.2vh]',
        isRunning && standing === 'trailing' && 'translate-y-[2.2vh]'
      )}>
      {/* Older browsers stack each FitText on its own, so the whole first one is raised over the surname.
          The paddings keep the height when a long name shrinks. */}
      <h1 className='w-full leading-none *:first:z-1'>
        <FitText className='-mb-[0.4em] pt-[calc(0.6*(var(--fit-max)-1em))] font-northwell text-primary normal-case [--fit-max:min(12vh,7.4vw)] portrait:[--fit-max:12vw]'>
          {firstName || NON_BREAKING_SPACE}
        </FitText>
        <FitText className='pb-[calc(var(--fit-max)-1em)] [--fit-max:5.6vw] portrait:[--fit-max:8.5vw]'>
          {lastName || NON_BREAKING_SPACE}
        </FitText>
      </h1>
      {(hasResult || total.duration !== null) && (
        <div>
          {hasResult && (
            <div
              className={cn(
                'broadcast-title text-[min(5vw,10vh)] leading-[1.1] portrait:text-[7.5vw]',
                isWinner && 'text-yellow-400'
              )}>
              {isWinner ? loc.no.match.form.winner : loc.no.match.form.loser}
            </div>
          )}
          <div
            className={cn(
              'font-f1 text-[3vw] leading-tight tracking-[-0.035em] italic tabular-nums portrait:text-[6vw]',
              toneText[total.tone]
            )}>
            {total.duration === null
              ? NON_BREAKING_SPACE
              : formatClock(total.duration)}
          </div>
        </div>
      )}
    </section>
  )
}
