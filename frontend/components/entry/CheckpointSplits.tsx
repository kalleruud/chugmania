import loc from '@common/locale/locales'
import type { Checkpoint } from '@common/models/checkpoint'
import { formatTime } from '@common/utils/time'
import { Flag, Timer } from 'lucide-react'
import { twMerge } from 'tailwind-merge'

type Player = { name: string; checkpoints: Checkpoint[] }

type Row = { index: number; lap: number; cells: (Checkpoint | undefined)[] }

function segmentLap(checkpoint: Checkpoint): number {
  return checkpoint.type === 'lap' ? checkpoint.lap - 1 : checkpoint.lap
}

function label(checkpoint: Checkpoint): string {
  if (checkpoint.type === 'finish') return loc.no.entry.finish
  if (checkpoint.type === 'lap') return loc.no.entry.lap(checkpoint.lap - 1)
  return loc.no.entry.checkpoint(checkpoint.lapIndex)
}

function time(ms: number): string {
  return formatTime(ms).replace(/^0/, '')
}

function buildRows(players: Player[]): Row[] {
  const byIndex = new Map<number, Row>()
  players.forEach((player, seat) => {
    for (const checkpoint of player.checkpoints) {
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

function groupByLap(rows: Row[]): [number, Row[]][] {
  const laps = new Map<number, Row[]>()
  for (const row of rows) laps.set(row.lap, [...(laps.get(row.lap) ?? []), row])
  return [...laps.entries()]
}

export default function CheckpointSplits({
  players,
}: Readonly<{ players: Player[] }>) {
  const rows = buildRows(players)
  if (rows.length === 0)
    return (
      <div className='flex items-center gap-3 rounded-lg border border-dashed p-6 text-muted-foreground'>
        <Timer className='size-5 shrink-0' />
        {loc.no.entry.noCheckpoints}
      </div>
    )

  const laps = groupByLap(rows)
  const showLaps = laps.length > 1
  const isDuel = players.length === 2
  const widest = Math.max(...rows.map(row => Math.abs(gapOf(row) ?? 0)), 1)

  return (
    <div className='flex flex-col gap-6'>
      {isDuel && <DuelHeader players={players} />}
      {laps.map(([lap, lapRows]) => (
        <div key={lap} className='flex flex-col gap-1'>
          {showLaps && (
            <div
              className={twMerge(
                'font-f1-bold items-center gap-x-3 px-3 pb-2 text-sm whitespace-nowrap text-muted-foreground uppercase',
                isDuel ? DUEL_GRID : 'flex justify-between'
              )}>
              <span className='flex items-center gap-3'>
                <span className='h-4 w-1 -skew-x-12 bg-primary' />
                <span className={twMerge(isDuel && 'hidden sm:inline')}>
                  {loc.no.entry.lap(lap)}
                </span>
                {isDuel && <span className='sm:hidden'>R{lap}</span>}
              </span>
              {players.map((_, seat) => (
                <LapTime
                  key={seat}
                  rows={lapRows}
                  seat={seat}
                  isDuel={isDuel}
                />
              ))}
            </div>
          )}
          {isDuel ? (
            <DuelRows rows={lapRows} widest={widest} />
          ) : (
            <SoloRows rows={lapRows} />
          )}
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

function LapTime({
  rows,
  seat,
  isDuel,
}: Readonly<{ rows: Row[]; seat: number; isDuel: boolean }>) {
  const cells = rows.flatMap(row => row.cells[seat] ?? [])
  const complete = cells.at(-1)?.type !== 'checkpoint'
  const total = cells.reduce((sum, cell) => sum + cell.splitMs, 0)
  const text = complete && cells.length > 0 ? time(total) : ''
  return (
    <span
      className={twMerge(
        'font-f1-italic tracking-normal text-foreground normal-case tabular-nums',
        isDuel && seat === 0 && 'col-start-2 text-right',
        isDuel && seat === 1 && 'col-start-4'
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

function SoloRows({ rows }: Readonly<{ rows: Row[] }>) {
  const checkpoints = rows.flatMap(row => row.cells[0] ?? [])
  const slowest = Math.max(...checkpoints.map(c => c.splitMs), 1)
  return checkpoints.map(checkpoint => (
    <div
      key={checkpoint.index}
      className='grid grid-cols-[4.5rem_1fr_auto] items-center gap-x-4 rounded-md px-3 py-2.5 odd:bg-foreground/3 sm:grid-cols-[6rem_1fr_6rem_8rem]'>
      <CheckpointLabel checkpoint={checkpoint} />
      <div className='h-1.5 overflow-hidden rounded-full bg-foreground/10'>
        <div
          className='h-full rounded-full bg-linear-to-r from-primary/40 to-primary'
          style={{ width: `${(checkpoint.splitMs / slowest) * 100}%` }}
        />
      </div>
      <span className='font-f1-italic hidden text-right text-sm text-muted-foreground tabular-nums sm:block'>
        +{formatTime(checkpoint.splitMs, true)}
      </span>
      <span className='font-f1-italic text-right text-lg tabular-nums'>
        {time(checkpoint.durationMs)}
      </span>
    </div>
  ))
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
  const isEnd = checkpoint.type !== 'checkpoint'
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
