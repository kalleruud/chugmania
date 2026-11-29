import loc from '@common/locale/locales'
import type { Checkpoint } from '@common/models/checkpoint'
import { DEFAULT_LOCALE, DEFAULT_ZONE } from '@common/utils/date'
import { formatTime } from '@common/utils/time'
import { Flag, Timer } from 'lucide-react'
import { DateTime } from 'luxon'
import type { ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'

type Player = { name: string; checkpoints: Checkpoint[] }

type Row = { index: number; lap: number; cells: (Checkpoint | undefined)[] }

function isRacing(checkpoint: Checkpoint): boolean {
  return checkpoint.type !== 'start' && checkpoint.type !== 'chug'
}

function segmentLap(checkpoint: Checkpoint): number {
  return checkpoint.type === 'lap' ? checkpoint.lap - 1 : checkpoint.lap
}

function label(checkpoint: Checkpoint): string {
  if (checkpoint.type === 'finish') return loc.no.entry.finish
  if (checkpoint.type === 'chug') return loc.no.entry.chug
  if (checkpoint.type === 'lap') return loc.no.entry.lap(checkpoint.lap - 1)
  return loc.no.entry.checkpoint(checkpoint.lapIndex)
}

function time(ms: number): string {
  return formatTime(ms).replace(/^0/, '')
}

function clock(ms: number): string {
  return DateTime.fromMillis(ms, { zone: DEFAULT_ZONE })
    .setLocale(DEFAULT_LOCALE)
    .toFormat('HH:mm:ss')
}

function groupByLap<T>(
  items: T[],
  lapOf: (item: T) => number
): [number, T[]][] {
  const laps = new Map<number, T[]>()
  for (const item of items) {
    const lap = lapOf(item)
    laps.set(lap, [...(laps.get(lap) ?? []), item])
  }
  return [...laps.entries()]
}

export default function CheckpointSplits({
  players,
}: Readonly<{ players: Player[] }>) {
  const isDuel = players.length === 2
  const visible = (checkpoint: Checkpoint) =>
    !isDuel || checkpoint.type !== 'start'
  if (!players.some(player => player.checkpoints.some(visible)))
    return (
      <div className='flex items-center gap-3 rounded-lg border border-dashed p-6 text-muted-foreground'>
        <Timer className='size-5 shrink-0' />
        {loc.no.entry.noCheckpoints}
      </div>
    )
  if (players.length === 1)
    return <LapTimeline checkpoints={players[0].checkpoints} />
  return <DuelSplits players={players} />
}

function LapTimeline({ checkpoints }: Readonly<{ checkpoints: Checkpoint[] }>) {
  const start = checkpoints.find(c => c.type === 'start')
  const chug = checkpoints.find(c => c.type === 'chug')
  const finish = checkpoints.find(c => c.type === 'finish')
  const laps = groupByLap(checkpoints.filter(isRacing), segmentLap).map(
    ([lap, segments]) => ({
      lap,
      segments,
      durationMs: segments.reduce((sum, c) => sum + c.splitMs, 0),
      complete: segments.at(-1)?.type !== 'checkpoint',
    })
  )
  const longest = Math.max(...laps.map(lap => lap.durationMs), 1)

  return (
    <ol className='flex flex-col gap-1'>
      {start && (
        <TimelineRow label={loc.no.entry.start} marker>
          <span className='col-span-2 text-right'>
            {clock(start.occurredAt)}
          </span>
        </TimelineRow>
      )}
      {chug && (
        <TimelineRow label={loc.no.entry.chug}>
          <span className='col-span-2 text-right'>
            {formatTime(chug.durationMs, true)}
          </span>
        </TimelineRow>
      )}
      {laps.map(lap => (
        <TimelineRow key={lap.lap} label={loc.no.entry.lap(lap.lap)}>
          <div className='flex h-3 min-w-0'>
            <div
              className='flex h-full gap-0.5'
              style={{ width: `${(lap.durationMs / longest) * 100}%` }}>
              {lap.segments.map((segment, i) => (
                <span
                  key={segment.index}
                  title={`${label(segment)} +${formatTime(segment.splitMs, true)}`}
                  className={twMerge(
                    'h-full min-w-0.5 first:rounded-l-full last:rounded-r-full',
                    i % 2 === 0 ? 'bg-primary' : 'bg-primary/55',
                    !lap.complete && 'opacity-50'
                  )}
                  style={{ flexGrow: segment.splitMs }}
                />
              ))}
            </div>
          </div>
          <span
            className={twMerge(
              'text-right',
              !lap.complete && 'text-muted-foreground'
            )}>
            {time(lap.durationMs)}
          </span>
        </TimelineRow>
      ))}
      {finish && (
        <TimelineRow label={loc.no.entry.finish} marker>
          <span className='col-span-2 text-right text-xl text-primary sm:text-2xl'>
            {time(finish.durationMs)}
          </span>
        </TimelineRow>
      )}
    </ol>
  )
}

function TimelineRow({
  label,
  marker,
  children,
}: Readonly<{ label: string; marker?: boolean; children: ReactNode }>) {
  return (
    <li className='font-f1-italic grid grid-cols-[5rem_1fr_6.5rem] items-center gap-x-4 rounded-md px-3 py-3 text-lg tabular-nums odd:bg-foreground/3 sm:grid-cols-[7rem_1fr_8rem]'>
      <span
        className={twMerge(
          'flex items-center gap-1.5 font-kh-interface text-sm text-muted-foreground not-italic',
          marker && 'text-foreground'
        )}>
        {marker && <Flag className='size-3.5 shrink-0 text-primary' />}
        <span className='truncate'>{label}</span>
      </span>
      {children}
    </li>
  )
}

function buildRows(players: Player[]): Row[] {
  const byIndex = new Map<number, Row>()
  players.forEach((player, seat) => {
    for (const checkpoint of player.checkpoints.filter(isRacing)) {
      const row = byIndex.get(checkpoint.index) ?? {
        index: checkpoint.index,
        lap: segmentLap(checkpoint),
        cells: players.map(() => undefined),
      }
      row.cells[seat] = checkpoint
      byIndex.set(checkpoint.index, row)
    }
  })
  return [...byIndex.values()].sort((a, b) => a.index - b.index)
}

function DuelSplits({ players }: Readonly<{ players: Player[] }>) {
  const rows = buildRows(players)
  const chugs = players.map(p => p.checkpoints.find(c => c.type === 'chug'))
  const laps = groupByLap(rows, row => row.lap)
  const showLaps = laps.length > 1
  const chugRow: Row = { index: 0, lap: 0, cells: chugs }
  const widest = Math.max(
    ...[chugRow, ...rows].map(row => Math.abs(gapOf(row) ?? 0)),
    1
  )

  return (
    <div className='flex flex-col gap-6'>
      <DuelHeader players={players} />
      {chugs.some(Boolean) && <DuelRows rows={[chugRow]} widest={widest} />}
      {laps.map(([lap, lapRows]) => (
        <div key={lap} className='flex flex-col gap-1'>
          {showLaps && (
            <div
              className={twMerge(
                DUEL_GRID,
                'font-f1-bold items-center gap-x-3 px-3 pb-2 text-sm whitespace-nowrap text-muted-foreground uppercase'
              )}>
              <span className='flex items-center gap-3'>
                <span className='h-4 w-1 -skew-x-12 bg-primary' />
                <span className='hidden sm:inline'>
                  {loc.no.entry.lap(lap)}
                </span>
                <span className='sm:hidden'>R{lap}</span>
              </span>
              {players.map((_, seat) => (
                <LapTime key={seat} rows={lapRows} seat={seat} />
              ))}
            </div>
          )}
          <DuelRows rows={lapRows} widest={widest} />
        </div>
      ))}
    </div>
  )
}

function gapOf({ cells: [a, b] }: Row): number | undefined {
  return a && b ? a.durationMs - b.durationMs : undefined
}

const DUEL_GRID =
  'grid grid-cols-[4.25rem_1fr_5rem_1fr] sm:grid-cols-[6rem_1fr_10rem_1fr]'

function LapTime({ rows, seat }: Readonly<{ rows: Row[]; seat: number }>) {
  const cells = rows.flatMap(row => row.cells[seat] ?? [])
  const complete = cells.at(-1)?.type !== 'checkpoint'
  const total = cells.reduce((sum, cell) => sum + cell.splitMs, 0)
  const text = complete && cells.length > 0 ? time(total) : ''
  return (
    <span
      className={twMerge(
        'font-f1-italic tracking-normal text-foreground normal-case tabular-nums',
        seat === 0 ? 'col-start-2 text-right' : 'col-start-4'
      )}>
      {text}
    </span>
  )
}

function DuelHeader({ players }: Readonly<{ players: Player[] }>) {
  return (
    <div
      className={twMerge(
        DUEL_GRID,
        'font-f1-bold gap-x-3 px-3 text-xs tracking-widest text-muted-foreground uppercase'
      )}>
      <span />
      <span className='truncate text-right'>{players[0].name}</span>
      <span className='text-center'>{loc.no.entry.gap}</span>
      <span className='truncate'>{players[1].name}</span>
    </div>
  )
}

function DuelRows({ rows, widest }: Readonly<{ rows: Row[]; widest: number }>) {
  return (
    <>
      {rows.map(row => {
        const [a, b] = row.cells
        const gap = gapOf(row)
        const checkpoint = a ?? b
        if (!checkpoint) return null
        return (
          <div
            key={row.index}
            className={twMerge(
              DUEL_GRID,
              'items-center gap-x-3 rounded-md px-3 py-2.5 odd:bg-foreground/3'
            )}>
            <CheckpointLabel checkpoint={checkpoint} />
            <DuelCell checkpoint={a} faster={isFaster(a, b)} align='right' />
            <GapBar gap={gap} widest={widest} />
            <DuelCell checkpoint={b} faster={isFaster(b, a)} align='left' />
          </div>
        )
      })}
    </>
  )
}

function isFaster(
  self: Checkpoint | undefined,
  other: Checkpoint | undefined
): boolean {
  return !!self && !!other && self.splitMs < other.splitMs
}

function CheckpointLabel({ checkpoint }: Readonly<{ checkpoint: Checkpoint }>) {
  const isEnd = checkpoint.type === 'lap' || checkpoint.type === 'finish'
  return (
    <span
      className={twMerge(
        'flex items-center gap-1.5 font-kh-interface text-sm text-muted-foreground tabular-nums',
        isEnd && 'text-foreground'
      )}>
      {isEnd && <Flag className='size-3.5 shrink-0 text-primary' />}
      {checkpoint.type === 'lap' ? (
        <>
          <span className='sm:hidden'>R{checkpoint.lap - 1}</span>
          <span className='hidden truncate sm:inline'>{label(checkpoint)}</span>
        </>
      ) : (
        <span className='truncate'>{label(checkpoint)}</span>
      )}
    </span>
  )
}

function DuelCell({
  checkpoint,
  faster,
  align,
}: Readonly<{
  checkpoint: Checkpoint | undefined
  faster: boolean
  align: 'left' | 'right'
}>) {
  return (
    <div
      className={twMerge(
        'flex min-w-0 flex-col tabular-nums',
        align === 'right' ? 'items-end' : 'items-start'
      )}>
      {checkpoint ? (
        <>
          <span className='font-f1-italic text-base sm:text-lg'>
            {time(checkpoint.durationMs)}
          </span>
          <span
            className={twMerge(
              'font-f1-italic text-xs text-muted-foreground',
              faster && 'text-purple-400'
            )}>
            +{formatTime(checkpoint.splitMs, true)}
          </span>
        </>
      ) : (
        <span className='text-muted-foreground'>—</span>
      )}
    </div>
  )
}

function GapBar({
  gap,
  widest,
}: Readonly<{ gap: number | undefined; widest: number }>) {
  if (gap === undefined) return <span />
  const width = `${(Math.abs(gap) / widest) * 50}%`
  const leftLeads = gap < 0
  return (
    <div className='flex flex-col items-center gap-1'>
      <span
        className={twMerge(
          'font-f1-italic text-xs tabular-nums sm:text-sm',
          gap === 0 ? 'text-muted-foreground' : 'text-foreground'
        )}>
        {gap === 0 ? '0.000' : formatTime(Math.abs(gap), true)}
      </span>
      <div className='relative h-1.5 w-full rounded-full bg-foreground/10'>
        <span className='absolute inset-y-0 left-1/2 w-px bg-foreground/40' />
        <span
          className={twMerge(
            'absolute inset-y-0 rounded-full bg-primary',
            leftLeads ? 'right-1/2' : 'left-1/2'
          )}
          style={{ width }}
        />
      </div>
    </div>
  )
}
