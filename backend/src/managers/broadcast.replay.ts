import loc from '@common/locale/locales'
import type { BroadcastSeat, BroadcastTiming } from '@common/models/broadcast'
import type { Match } from '@common/models/match'
import type { TrackRow } from '@common/models/track'
import { isUnplayed } from '@common/utils/activeEntry'
import {
  firstFinish,
  getPlayerEvents,
  isCrossing,
  isTimedFinish,
  type PlayerEvent,
  type ReceivedEvent,
} from '../models/webhook'
import type {
  Event,
  Map,
  PlayerCheckpointEvent,
} from '../models/webhook.generated'

type Layout = Pick<BroadcastTiming, 'laps' | 'sectors'>
export type BroadcastEntry = Pick<
  Match,
  'status' | 'deletedAt' | 'track' | 'webhookCapture'
>

const MAX_SEGMENTS = 1000

function getMax(values: number[], floor: number): number {
  return values.reduce((max, value) => Math.max(max, value), floor)
}

function getCrossedPoint(event: PlayerCheckpointEvent) {
  const checkpoint = event.checkpoint as
    Partial<typeof event.checkpoint> | undefined
  const { lapNumber, checkpointLapIndex, checkpointIndex } = checkpoint ?? {}
  if (lapNumber === undefined || checkpointLapIndex === undefined)
    return undefined
  return {
    lap: lapNumber,
    index: checkpointLapIndex,
    overall: checkpointIndex,
    isFinish: event.type === 'finish',
  }
}

function getLayout(events: Event[], track: TrackRow | undefined): Layout {
  const start = events.find(event => event.type === 'start')
  const map: Partial<Map> = start?.map ?? {}
  const points = events
    .filter(isCrossing)
    .filter(event => event.type !== 'finish' || isTimedFinish(event))
    .flatMap(event => getCrossedPoint(event) ?? [])
  const finishes = points.filter(point => point.isFinish)

  function getSectors(): number {
    if (map.checkpointsPerLap != null) return map.checkpointsPerLap + 1
    const sectorsFromLaterLaps = points.flatMap(({ lap, index, overall }) =>
      lap > 1 && overall !== undefined ? [(overall - index) / (lap - 1)] : []
    )
    const captured = [
      ...finishes.map(({ index }) => index),
      ...sectorsFromLaterLaps.filter(Number.isInteger),
    ]
    const known =
      captured.length > 0 ? captured : [(track?.checkpointsPerLap ?? 0) + 1]
    const observed = points.map(({ index, isFinish }) =>
      isFinish ? index : index + 1
    )
    return getMax([...known, ...observed], 1)
  }

  function getLaps(): number {
    if (map.totalLaps != null) return map.totalLaps
    if (map.isLaps === false) return 1
    if (finishes.length > 0) return finishes[0].lap
    return getMax([track?.totalLaps ?? 1, ...points.map(({ lap }) => lap)], 1)
  }

  return { laps: getLaps(), sectors: getSectors() }
}

function isValidLayout({ laps, sectors }: Layout): boolean {
  return (
    Number.isSafeInteger(laps) &&
    Number.isSafeInteger(sectors) &&
    laps >= 1 &&
    sectors >= 1 &&
    laps * sectors <= MAX_SEGMENTS
  )
}

function replaySeat(
  events: PlayerEvent[],
  finish: Event | undefined,
  chug: number | null,
  { laps, sectors }: Layout
): BroadcastSeat {
  const seat: BroadcastSeat = {
    chug,
    finish: null,
    splits: {},
    respawn: null,
  }
  for (const event of events) {
    if (event.type === 'first_throttle') {
      seat.chug ??= Math.max(0, event.durationMs)
    } else if (event.type === 'respawn') {
      seat.respawn = event.durationMs
    } else if (event === finish) {
      seat.finish = event.durationMs
      seat.splits[laps * sectors] ??= event.durationMs
    } else if (event.type !== 'finish') {
      const point = getCrossedPoint(event)
      const split = point ? (point.lap - 1) * sectors + point.index : 0
      if (split > 0 && split <= laps * sectors)
        seat.splits[split] ??= event.durationMs
    }
  }
  return seat
}

function replay(
  events: Event[],
  initialChugs: (number | null)[],
  layout: Layout
) {
  const finishes = initialChugs.map((_, playerIndex) =>
    firstFinish(events, playerIndex)
  )
  const cutoff = Math.min(
    ...finishes.map(finish => finish?.durationMs ?? Infinity)
  )
  const raced = events.filter(event => event.durationMs <= cutoff)
  return {
    elapsed: getMax(
      raced.map(event => event.durationMs),
      0
    ),
    seats: finishes.map((finish, playerIndex) =>
      replaySeat(
        getPlayerEvents(raced, playerIndex),
        finish,
        initialChugs[playerIndex],
        layout
      )
    ),
  }
}

function getUnbroken(events: Event[]): Event[] {
  const gap = events.findIndex(
    (event, i) => i > 0 && event.sequence !== events[i - 1].sequence + 1
  )
  return gap < 0 ? events : events.slice(0, gap)
}

function getTimeSinceStart(received: ReceivedEvent[]): number {
  const now = Date.now()
  return getMax(
    received.map(
      ({ event, receivedAt }) => now - receivedAt + event.durationMs
    ),
    0
  )
}

// Events can arrive out of order: until the race settles, only those before the first gap are replayed.
function getEventState(entry: BroadcastEntry, all: Event[]) {
  const unbroken = getUnbroken(all)
  const end = all.find(event => event.type === 'end')
  const live = entry.status === 'in_progress' && !end
  const pending =
    isUnplayed(entry) &&
    end?.endReason === 'completed' &&
    !unbroken.includes(end) &&
    !all.some(isTimedFinish)
  return { events: live || pending ? unbroken : all, live, pending, end }
}

type Recording = {
  received: ReceivedEvent[]
  track: TrackRow | undefined
  // One per seat, also when nothing is stored.
  storedChugs: (number | null)[]
}

export function getBroadcastTiming(
  entry: BroadcastEntry,
  { received, track, storedChugs }: Recording
): BroadcastTiming {
  const { events, live, pending, end } = getEventState(
    entry,
    received.map(({ event }) => event)
  )

  const layout = getLayout(events, track)
  if (!isValidLayout(layout))
    throw new Error(loc.no.broadcast.error.invalid_layout)

  const counted =
    entry.status === 'cancelled'
      ? events.filter(event => event.type !== 'finish')
      : events
  const chugsWithoutRecording = storedChugs.map(chug =>
    events.length ? null : chug
  )
  const replayed = replay(counted, chugsWithoutRecording, layout)
  const running =
    live && events.length > 0 && !replayed.seats.some(seat => seat.finish)
  return {
    capture: entry.webhookCapture,
    ...layout,
    elapsed: running
      ? Math.max(replayed.elapsed, getTimeSinceStart(received))
      : replayed.elapsed,
    running,
    ended: !!end,
    pending,
    seats: replayed.seats,
  }
}
