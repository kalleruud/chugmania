import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import type { Car as CarPosition, Lane, Layout, Mark, Tone } from '@/lib/race'
import loc from '@common/locale/locales'
import { formatTime } from '@common/utils/time'
import { Beer, Car } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'

export type RaceLane = {
  name: string
  color: string
  lane: Lane
  car: CarPosition | null
  dnf: boolean
  chugging: boolean
}

type LapView = {
  marks: (Mark | null)[]
  weights: number[]
  total: Mark | null
  car: { segment: number; progress: number } | null
}

const BAR: Record<Tone, string> = {
  best: 'bg-purple-500',
  personal: 'bg-green-500',
  regular: 'bg-[#F9E100]',
}

const TEXT: Record<Tone, string> = {
  best: 'text-purple-400',
  personal: 'text-green-400',
  regular: 'text-[#F9E100]',
}

const CHECKERED: CSSProperties = {
  background:
    'repeating-conic-gradient(#f7f7f8 0 25%, #0f1117 0 50%) 0 0 / 8px 8px',
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

function sectorLaps(layout: Layout, lane: RaceLane): LapView[] {
  const perLap = layout.weights.length
  return lane.lane.laps.map((total, lap) => ({
    marks: lane.lane.sectors.slice(lap * perLap, (lap + 1) * perLap),
    weights: layout.weights,
    total,
    car:
      lane.car && Math.floor(lane.car.index / perLap) === lap
        ? { segment: lane.car.index % perLap, progress: lane.car.progress }
        : null,
  }))
}

export function RaceLaneRow({
  layout,
  lane,
  below = false,
}: Readonly<{ layout: Layout; lane: RaceLane; below?: boolean }>) {
  return (
    <div className='hidden md:block'>
      <LaneRow lane={lane} laps={sectorLaps(layout, lane)} below={below} />
    </div>
  )
}

export default function RaceLine({
  layout,
  lanes,
  desktop = true,
}: Readonly<{ layout: Layout; lanes: RaceLane[]; desktop?: boolean }>) {
  return (
    <div className='flex flex-col gap-4 md:gap-6'>
      {desktop && (
        <div className='hidden flex-col gap-[7vh] pb-[4vh] md:flex'>
          {lanes.map((lane, seat) => (
            <LaneRow key={seat} lane={lane} laps={sectorLaps(layout, lane)} />
          ))}
        </div>
      )}
      <div
        className='grid gap-4 md:hidden'
        style={{
          gridTemplateColumns: `repeat(${lanes.length}, minmax(0, 1fr))`,
        }}>
        {lanes.map((lane, seat) => (
          <VerticalLane
            key={seat}
            lane={lane}
            laps={sectorLaps(layout, lane)}
          />
        ))}
      </div>
      <Legend />
    </div>
  )
}

function MarkTime({
  mark,
  className,
}: Readonly<{ mark: Mark | null; className?: string }>) {
  if (!mark) return null
  return (
    <span
      className={twMerge(
        'font-f1 tabular-nums',
        TEXT[mark.tone],
        mark.slower && 'opacity-40',
        className
      )}>
      {formatTime(mark.ms, true)}
    </span>
  )
}

function CarChip({
  color,
  dnf,
  className,
  style,
}: Readonly<{
  color: string
  dnf: boolean
  className?: string
  style?: CSSProperties
}>) {
  return (
    <span
      className={twMerge(
        'absolute top-1/2 z-10 flex size-8 -translate-1/2 items-center justify-center rounded-full text-background shadow-lg md:size-[min(5vh,2.75rem)]',
        className
      )}
      style={{ backgroundColor: dnf ? '#3d4049' : color, ...style }}>
      <Car className='size-[60%]' />
    </span>
  )
}

const TIME_TEXT = 'text-sm md:text-[min(2.6vh,1.2rem)]'

function SectorTip({
  mark,
  children,
}: Readonly<{ mark: Mark | null; children: ReactNode }>) {
  if (!mark) return children
  return (
    <Tooltip>
      <TooltipTrigger
        asChild
        aria-label={formatTime(mark.ms, true)}
        tabIndex={0}>
        {children}
      </TooltipTrigger>
      <TooltipContent className='border-foreground/10 bg-background/90 px-2 py-1 backdrop-blur'>
        <MarkTime mark={{ ...mark, slower: false }} className='text-sm' />
      </TooltipContent>
    </Tooltip>
  )
}

function Segment({
  mark,
  weight,
  car,
  lane,
}: Readonly<{
  mark: Mark | null
  weight: number
  car: number | null
  lane: RaceLane
}>) {
  const filled = car !== null && `${Math.min(car, 1) * 100}%`
  return (
    <SectorTip mark={mark}>
      <div
        className='relative flex min-w-0 flex-col justify-center py-2'
        style={{ flexGrow: weight, flexBasis: 0 }}>
        <div
          className={twMerge(
            'relative h-1.5 w-full shrink-0 rounded-full bg-foreground/10 md:h-2',
            mark && BAR[mark.tone],
            mark?.slower && 'opacity-30',
            !mark && lane.dnf && !filled && 'opacity-40'
          )}>
          {filled && (
            <>
              <span
                className='absolute inset-y-0 left-0 rounded-full bg-foreground/35'
                style={{ width: filled }}
              />
              <CarChip
                color={lane.color}
                dnf={lane.dnf}
                style={{ left: filled }}
              />
            </>
          )}
        </div>
      </div>
    </SectorTip>
  )
}

function Line({ checkered }: Readonly<{ checkered: boolean }>) {
  return (
    <span
      aria-hidden
      className={twMerge(
        'h-6 w-1 shrink-0 rounded-[1px] bg-foreground md:h-8',
        checkered && 'w-2'
      )}
      style={checkered ? CHECKERED : undefined}
    />
  )
}

function LaneRow({
  lane,
  laps,
  below = false,
}: Readonly<{ lane: RaceLane; laps: LapView[]; below?: boolean }>) {
  const chug = lane.lane.chug
  return (
    <div
      className={twMerge(
        'grid grid-cols-[minmax(4rem,6vw)_minmax(0,1fr)_minmax(4rem,6vw)] items-end gap-x-[1.5vw]',
        below && 'items-start'
      )}>
      <div
        className={twMerge(
          'flex flex-col items-center gap-1',
          below && 'flex-col-reverse'
        )}>
        <span className={twMerge('h-5 leading-none md:h-[3vh]', TIME_TEXT)}>
          <MarkTime mark={chug} />
        </span>
        <Beer
          aria-label={loc.no.entry.chug}
          className={twMerge(
            'size-6 shrink-0 md:size-[min(4.5vh,2.25rem)]',
            chug ? TEXT[chug.tone] : 'text-foreground/25',
            chug?.slower && 'opacity-35',
            lane.chugging && 'text-foreground motion-safe:animate-pulse'
          )}
        />
      </div>
      <div
        className={twMerge(
          'flex items-center gap-1.5 md:gap-[0.8vw]',
          below ? 'pb-6 md:pb-[3.5vh]' : 'pt-6 md:pt-[3.5vh]'
        )}>
        <Line checkered={false} />
        {laps.map((lap, i) => (
          <div
            key={i}
            className='flex min-w-0 flex-1 items-center gap-1.5 md:gap-[0.8vw]'>
            <div className='relative flex min-w-0 flex-1 gap-1 md:gap-1.5'>
              {lap.marks.map((mark, segment) => (
                <Segment
                  key={segment}
                  mark={mark}
                  weight={lap.weights[segment]}
                  car={lap.car?.segment === segment ? lap.car.progress : null}
                  lane={lane}
                />
              ))}
            </div>
            <div className='relative flex shrink-0'>
              <MarkTime
                mark={lap.total}
                className={twMerge(
                  'font-f1-italic absolute left-1/2 -translate-x-1/2 leading-none whitespace-nowrap',
                  below
                    ? 'top-full mt-1 md:mt-[1vh]'
                    : 'bottom-full mb-1 md:mb-[1vh]',
                  TIME_TEXT
                )}
              />
              <Line checkered />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function VerticalLane({
  lane,
  laps,
}: Readonly<{ lane: RaceLane; laps: LapView[] }>) {
  const chug = lane.lane.chug
  const weights = laps[0]?.weights ?? [1]
  const average = sum(weights) / weights.length
  return (
    <div className='flex min-w-0 flex-col pl-3'>
      <span
        className='font-f1-black truncate pb-3 text-sm tracking-wider uppercase'
        style={{ color: lane.color }}>
        {lane.name}
      </span>
      <div className='flex items-center gap-2 pb-3'>
        <Beer
          aria-label={loc.no.entry.chug}
          className={twMerge(
            'size-6 shrink-0 -translate-x-2.5',
            chug ? TEXT[chug.tone] : 'text-foreground/25',
            chug?.slower && 'opacity-35',
            lane.chugging && 'text-foreground motion-safe:animate-pulse'
          )}
        />
        <MarkTime mark={chug} className='-ml-2 text-lg' />
      </div>
      <span
        aria-hidden
        className='h-1 w-5 -translate-x-2 rounded-[1px] bg-foreground'
      />
      {laps.map((lap, i) => (
        <div key={i} className='flex flex-col gap-1 pt-1.5'>
          {lap.marks.map((mark, segment) => {
            const car = lap.car?.segment === segment ? lap.car.progress : null
            const filled = car !== null && `${Math.min(car, 1) * 100}%`
            return (
              <SectorTip key={segment} mark={mark}>
                <div
                  className='-ml-[1.125rem] flex w-10 justify-center'
                  style={{
                    height: `${(lap.weights[segment] / average) * 2}rem`,
                  }}>
                  <div
                    className={twMerge(
                      'relative w-1 shrink-0 rounded-full bg-foreground/10',
                      mark && BAR[mark.tone],
                      mark?.slower && 'opacity-30',
                      !mark && lane.dnf && !filled && 'opacity-40'
                    )}>
                    {filled && (
                      <>
                        <span
                          className='absolute inset-x-0 top-0 rounded-full bg-foreground/35'
                          style={{ height: filled }}
                        />
                        <CarChip
                          color={lane.color}
                          dnf={lane.dnf}
                          className='left-1/2 size-7 md:size-7'
                          style={{ top: filled }}
                        />
                      </>
                    )}
                  </div>
                </div>
              </SectorTip>
            )
          })}
          <div className='relative flex items-center gap-3 pt-0.5'>
            <span
              aria-hidden
              className='h-2 w-5 shrink-0 -translate-x-2 rounded-[1px]'
              style={CHECKERED}
            />
            <MarkTime mark={lap.total} className='font-f1-italic text-lg' />
          </div>
        </div>
      ))}
    </div>
  )
}

function Legend() {
  const items: [Tone, string][] = [
    ['best', loc.no.entry.legend.best],
    ['personal', loc.no.entry.legend.personal],
    ['regular', loc.no.entry.legend.regular],
  ]
  return (
    <ul className='flex flex-wrap items-center justify-end gap-x-6 gap-y-2 text-xs text-foreground/80 sm:text-sm md:justify-center'>
      {items.map(([tone, label]) => (
        <li key={tone} className='flex items-center gap-2'>
          <span className={twMerge('h-1.5 w-5 rounded-full', BAR[tone])} />
          {label}
        </li>
      ))}
    </ul>
  )
}
