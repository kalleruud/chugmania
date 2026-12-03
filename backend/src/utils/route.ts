import type { RoutePoint, RoutePointKind } from '@common/models/minimap'
import type { Ghost, GhostSample } from './gbx'

type Point = { x: number; y: number; z: number }

export type Route = {
  laps: number
  points: RoutePoint[]
  lengthM: number
  topSpeedKmh: number
  raceTimeMs: number
  respawns: number | null
}

export type LapInfo = {
  totalLaps: number | null
}

const START_DISTANCE = 100
const SAME_GATE_DISTANCE = 32
const MAX_SPEED = 350
const SPEED_WINDOW_MS = 250
const SIMPLIFY_TOLERANCE = 0.75

export class MinimapError extends Error {}

function at(samples: GhostSample[], time: number): Point {
  let low = 0
  let high = samples.length - 1
  if (time <= samples[0].time) return samples[0]
  if (time >= samples[high].time) return samples[high]
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (samples[mid].time <= time) low = mid
    else high = mid
  }
  const a = samples[low]
  const b = samples[high]
  const f = (time - a.time) / (b.time - a.time || 1)
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    z: a.z + (b.z - a.z) * f,
  }
}

function planDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

function isNear(a: Point, b: Point, distance: number): boolean {
  return planDistance(a, b) < distance && Math.abs(a.y - b.y) < 8
}

function checkpointsPerLap(
  ghost: Ghost,
  start: Point,
  { totalLaps }: LapInfo
): number {
  const count = ghost.checkpoints.length
  if (totalLaps !== null) {
    if (count % totalLaps !== 0)
      throw new MinimapError('Checkpoints do not match the lap count')
    return count / totalLaps
  }
  const gates = ghost.checkpoints.map(time => at(ghost.samples, time))
  for (let perLap = 1; perLap < count; perLap++) {
    if (count % perLap !== 0) continue
    const repeats = gates
      .slice(perLap)
      .every((gate, i) => isNear(gate, gates[i % perLap], SAME_GATE_DISTANCE))
    if (repeats && isNear(gates[perLap - 1], start, START_DISTANCE))
      return perLap
  }
  return count
}

function validate(ghost: Ghost) {
  const { checkpoints, raceTime, samples } = ghost
  if (checkpoints.length === 0) throw new MinimapError('No checkpoint times')
  if (checkpoints.some((time, i) => i > 0 && time <= checkpoints[i - 1]))
    throw new MinimapError('Checkpoint times are out of order')
  const finish = checkpoints.at(-1) ?? 0
  if (raceTime !== null && raceTime !== finish)
    throw new MinimapError('Finish time does not match the race time')
  if ((samples.at(-1)?.time ?? 0) < finish - 500)
    throw new MinimapError('Recording ends before the finish')
}

function slice(samples: GhostSample[], from: number, to: number): Point[] {
  return [
    at(samples, from),
    ...samples.filter(s => s.time > from && s.time < to),
    at(samples, to),
  ]
}

function distance3d(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

function length(points: Point[]): number {
  return points
    .slice(1)
    .reduce((total, point, i) => total + distance3d(point, points[i]), 0)
}

function speed(a: GhostSample, b: GhostSample): number {
  return distance3d(a, b) / ((b.time - a.time) / 1000 || 1)
}

function topSpeed(samples: GhostSample[], from: number, to: number): number {
  const inside = samples.filter(s => s.time >= from && s.time <= to)
  if (inside.some((s, i) => i > 0 && speed(inside[i - 1], s) > MAX_SPEED))
    throw new MinimapError('Recording jumps between positions')
  let fastest = 0
  let later = 0
  inside.forEach(sample => {
    while (
      later < inside.length &&
      inside[later].time - sample.time < SPEED_WINDOW_MS
    )
      later++
    if (later < inside.length)
      fastest = Math.max(fastest, speed(sample, inside[later]))
  })
  return fastest
}

export function buildRoute(ghost: Ghost, lapInfo: LapInfo): Route {
  validate(ghost)
  const { samples, checkpoints } = ghost
  const start = samples[0]
  const perLap = checkpointsPerLap(ghost, start, lapInfo)
  const laps = checkpoints.length / perLap
  const boundaries =
    laps >= 2
      ? checkpoints.slice(perLap - 1, perLap * 2)
      : [start.time, ...checkpoints]
  const end: RoutePointKind = laps >= 2 ? 'lap' : 'finish'
  const points = boundaries.slice(1).flatMap((to, sector) => {
    const raw = slice(samples, boundaries[sector], to)
    const kept = simplify(raw, 0, raw.length - 1)
    const last = sector === boundaries.length - 2
    return kept
      .map((index, j) =>
        point(
          raw[index],
          j === 0 ? 0 : length(raw.slice(kept[j - 1], index + 1)),
          kind(j === kept.length - 1, last, end)
        )
      )
      .slice(sector === 0 ? 0 : 1)
  })
  points[0].kind = 'start'
  return {
    laps,
    points,
    lengthM: Math.round(points.reduce((sum, p) => sum + p.distanceM, 0)),
    topSpeedKmh: Math.round(
      topSpeed(samples, boundaries[0], boundaries.at(-1) ?? 0) * 3.6
    ),
    raceTimeMs: checkpoints.at(-1) ?? 0,
    respawns: ghost.respawns,
  }
}

function kind(
  isSectorEnd: boolean,
  isLastSector: boolean,
  end: RoutePointKind
): RoutePointKind {
  if (!isSectorEnd) return 'point'
  return isLastSector ? end : 'checkpoint'
}

function point(
  { x, y, z }: Point,
  distanceM: number,
  kind: RoutePointKind
): RoutePoint {
  return {
    x: round(x),
    y: round(y),
    z: round(z),
    distanceM: round(distanceM),
    kind,
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

function simplify(points: Point[], first: number, last: number): number[] {
  if (last - first < 2) return first === last ? [first] : [first, last]
  const a = points[first]
  const b = points[last]
  const dx = b.x - a.x
  const dz = b.z - a.z
  const lengthSquared = dx * dx + dz * dz || 1
  let index = first
  let max = 0
  for (let i = first + 1; i < last; i++) {
    const p = points[i]
    const t = Math.min(
      Math.max(((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSquared, 0),
      1
    )
    const distance = Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
    const height = Math.abs(
      p.y - a.y - ((b.y - a.y) * (i - first)) / (last - first + 1)
    )
    const error = Math.max(distance, height / 4)
    if (error > max) {
      max = error
      index = i
    }
  }
  if (max <= SIMPLIFY_TOLERANCE) return [first, last]
  return [
    ...simplify(points, first, index).slice(0, -1),
    ...simplify(points, index, last),
  ]
}
