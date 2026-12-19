import { sectorLengths } from '@/lib/minimap'
import type { Checkpoint } from '@common/models/checkpoint'
import type { TrackRecords } from '@common/models/minimap'
import type { Track } from '@common/models/track'

export type Tone = 'best' | 'personal' | 'regular'

export type Mark = { ms: number; tone: Tone; slower: boolean }

export type Driver = {
  user: string | null
  checkpoints: Checkpoint[]
  durationMs: number | null
  chugMs: number | null
}

export type Layout = { laps: number; weights: number[] }

export type Lane = {
  chug: Mark | null
  sectors: (Mark | null)[]
  laps: (Mark | null)[]
}

export type ChugRecords = {
  best: number | null
  personal: Map<string, number>
}

export type Car = { index: number; progress: number }

const LINEAR_UNTIL = 0.85
const EASE_SPAN = 0.12
const FALLBACK_SECTOR_MS = 8000

function racing(checkpoints: Checkpoint[]): Checkpoint[] {
  return checkpoints.filter(c => c.type !== 'start' && c.type !== 'chug')
}

export function hasFinished(driver: Driver): boolean {
  return driver.checkpoints.some(c => c.type === 'finish')
}

function chugOf(driver: Driver): number | null {
  return (
    driver.checkpoints.find(c => c.type === 'chug')?.durationMs ?? driver.chugMs
  )
}

export function raceLayout(
  track: Track | null | undefined,
  drivers: Driver[]
): Layout {
  const route = track?.metadata?.route
  const lengths = route?.length ? sectorLengths(route) : []
  const perLap = Math.max((track?.checkpointsPerLap ?? 0) + 1, 1)
  const weights =
    lengths.length > 0 && lengths.every(length => length > 0)
      ? lengths
      : Array.from({ length: perLap }, () => 1)
  const observed = Math.max(...drivers.map(d => racing(d.checkpoints).length))
  const planned = track?.isLaps ? Math.max(track.totalLaps ?? 1, 1) : 1
  const laps = Math.max(planned, Math.ceil(observed / weights.length), 1)
  return { laps, weights }
}

function toneOf(ms: number, best?: number, personal?: number): Tone {
  if (best === undefined || ms <= best) return 'best'
  if (personal === undefined || ms <= personal) return 'personal'
  return 'regular'
}

function compare(own: number | undefined, other: number | undefined): boolean {
  return own !== undefined && other !== undefined && own > other
}

export function buildLanes(
  layout: Layout,
  drivers: Driver[],
  records: TrackRecords,
  chugs: ChugRecords
): Lane[] {
  const perLap = layout.weights.length
  const splits = drivers.map(d => racing(d.checkpoints).map(c => c.splitMs))
  const lapTotals = splits.map(own =>
    Array.from({ length: layout.laps }, (_, lap) => {
      const part = own.slice(lap * perLap, (lap + 1) * perLap)
      return part.length === perLap
        ? part.reduce((sum, ms) => sum + ms, 0)
        : undefined
    })
  )
  const chugTimes = drivers.map(d => chugOf(d) ?? undefined)
  const other = (seat: number) => (drivers.length === 2 ? 1 - seat : -1)

  return drivers.map((driver, seat) => {
    const rival = other(seat)
    const best = (sector: number) =>
      records.sectors.find(r => r.sector === sector)?.durationMs
    const personal = (sector: number) =>
      records.personalSectors.find(
        r => r.sector === sector && r.user === driver.user
      )?.durationMs
    const personalLap = records.personalLaps.find(
      r => r.user === driver.user
    )?.durationMs
    const chug = chugTimes[seat]
    return {
      chug:
        chug === undefined
          ? null
          : {
              ms: chug,
              tone: toneOf(
                chug,
                chugs.best ?? undefined,
                driver.user ? chugs.personal.get(driver.user) : undefined
              ),
              slower: compare(chug, chugTimes[rival]),
            },
      sectors: Array.from({ length: layout.laps * perLap }, (_, i) => {
        if (i >= splits[seat].length) return null
        const ms = splits[seat][i]
        const sector = i % perLap
        return {
          ms,
          tone: toneOf(ms, best(sector), personal(sector)),
          slower: compare(ms, splits[rival]?.[i]),
        }
      }),
      laps: lapTotals[seat].map((ms, lap) =>
        ms === undefined
          ? null
          : {
              ms,
              tone: toneOf(ms, records.bestLap?.durationMs, personalLap),
              slower: compare(ms, lapTotals[rival]?.[lap]),
            }
      ),
    }
  })
}

export function raceAnchor(drivers: Driver[]): Checkpoint | null {
  let anchor: Checkpoint | null = null
  for (const driver of drivers) {
    const last = driver.checkpoints.at(-1)
    if (last && (!anchor || last.occurredAt > anchor.occurredAt)) anchor = last
  }
  return anchor
}

export function raceClock(
  driver: Driver,
  anchor: Checkpoint | null,
  now: number,
  stopAt: number | null
): number | null {
  const finish = driver.checkpoints.find(c => c.type === 'finish')
  if (finish) return finish.durationMs
  const last = driver.checkpoints.at(-1)
  if (!last || !anchor) return null
  const running = Math.max(
    anchor.durationMs + Math.max(now - anchor.occurredAt, 0),
    last.durationMs
  )
  return stopAt === null ? running : Math.min(running, stopAt)
}

export function ease(fraction: number): number {
  if (fraction <= 0) return 0
  if (fraction < LINEAR_UNTIL) return fraction
  return (
    LINEAR_UNTIL +
    EASE_SPAN * (1 - Math.exp(-(fraction - LINEAR_UNTIL) / EASE_SPAN))
  )
}

export function carPosition(
  layout: Layout,
  driver: Driver,
  records: TrackRecords,
  clock: number | null
): Car | null {
  const passed = racing(driver.checkpoints)
  if (clock === null || hasFinished(driver)) return null
  if (chugOf(driver) === null && passed.length === 0)
    return { index: 0, progress: 0 }
  const total = layout.laps * layout.weights.length
  if (passed.length >= total) return null
  const index = passed.length
  const sector = index % layout.weights.length
  const last = driver.checkpoints.at(-1)
  const expected =
    records.personalSectors.find(
      r => r.sector === sector && r.user === driver.user
    )?.durationMs ??
    records.sectors.find(r => r.sector === sector)?.durationMs ??
    paceEstimate(layout, passed, sector)
  const elapsed = clock - (last?.durationMs ?? 0)
  return { index, progress: ease(elapsed / expected) }
}

function paceEstimate(
  layout: Layout,
  passed: Checkpoint[],
  sector: number
): number {
  const { weights } = layout
  const weight = weights[sector]
  if (passed.length === 0) {
    const average = weights.reduce((a, b) => a + b, 0) / weights.length
    return (FALLBACK_SECTOR_MS * weight) / average
  }
  const covered = passed.reduce(
    (sum, _, i) => sum + weights[i % weights.length],
    0
  )
  const spent = passed.reduce((sum, c) => sum + c.splitMs, 0)
  return (spent / covered) * weight
}

export function leaderGap(
  drivers: Driver[]
): { leader: number; gapMs: number | null } | null {
  if (drivers.length !== 2) return null
  const [a, b] = drivers.map(d => racing(d.checkpoints))
  const ahead = a.length === b.length ? null : Number(b.length > a.length)
  const common = Math.min(a.length, b.length)
  if (common > 0) {
    const at = [a[common - 1].durationMs, b[common - 1].durationMs]
    return {
      leader: ahead ?? Number(at[0] > at[1]),
      gapMs: Math.abs(at[0] - at[1]),
    }
  }
  const chugs = drivers.map(chugOf)
  if (chugs[0] !== null && chugs[1] !== null)
    return {
      leader: ahead ?? Number(chugs[0] > chugs[1]),
      gapMs: Math.abs(chugs[0] - chugs[1]),
    }
  return ahead === null ? null : { leader: ahead, gapMs: null }
}
