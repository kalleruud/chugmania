import { Progress } from '@/components/ui/progress'
import { formatClock, type SectorProgress } from '@/lib/race-progress'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import { toneText } from './tones'

type SectorBarProps = {
  sector: SectorProgress
  number: number
  lap: number
  isLabelBelow: boolean
  isLabelRightAligned: boolean
}

export default function SectorBar({
  sector: { duration, length, fill, tone, isSlower },
  number,
  lap,
  isLabelBelow,
  isLabelRightAligned,
}: Readonly<SectorBarProps>) {
  const isDriven = duration !== null
  const label = `${loc.no.tracks.minimap.sector(number)} · ${formatClock(duration)}`

  return (
    <div
      className={cn(
        'group relative flex h-[3vw] min-w-0 items-center',
        isDriven && 'cursor-pointer'
      )}
      style={{ flex: length }}
      {...(isDriven && {
        tabIndex: 0,
        role: 'img',
        'aria-label': `${loc.no.broadcast.lap(lap)} ${label}`,
      })}>
      <Progress
        value={fill * 100}
        aria-valuenow={fill * 100}
        aria-hidden
        className={cn(
          'h-[1.05vw] bg-gray-700 outline-offset-3 outline-white',
          isDriven &&
            'group-focus-visible:outline-2 group-[:hover]:outline-2 no-hover:group-focus:outline-2',
          toneText[tone],
          '*:bg-current',
          isSlower && '*:broadcast-stripes',
          fill === 1
            ? '*:transition-[transform,background-color] *:duration-400 *:ease-out motion-reduce:*:transition-none'
            : '*:transition-none'
        )}
      />
      {isDriven && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute z-2 hidden rounded-sm bg-gray-900 p-[0.55em] font-f1 text-[1.1vw] font-bold whitespace-nowrap',
            'shadow-[0_0_0_1px_#ffffff38,0_3px_10px_#0008]',
            'group-focus-visible:block group-[:hover]:z-3 group-[:hover]:block no-hover:group-focus:block',
            isLabelBelow
              ? 'top-[calc(100%+var(--label-space))]'
              : 'bottom-[calc(100%+var(--label-space))]',
            isLabelRightAligned ? 'right-0' : 'left-1/2 -translate-x-1/2'
          )}>
          {label}
        </span>
      )}
    </div>
  )
}
