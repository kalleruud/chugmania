import type { RoutePoint } from '@common/models/minimap'

export type Point = { x: number; y: number; height: number; sector: number }

export type GoalLine = {
  x: number
  y: number
  angle: number
  checkered: boolean
}

export type MapLayer =
  | { kind: 'bridge'; height: number; deck: Point[]; centre: Point[][] }
  | { kind: 'goal'; height: number; line: GoalLine }

export type MapDrawing = {
  width: number
  height: number
  road: Point[]
  centre: Point[][]
  layers: MapLayer[]
  arrow: { x: number; y: number; angle: number }
}

export type IconDrawing = {
  pieces: Point[][]
  gaps: Point[][]
  decks: Point[][]
}

export const MINIMAP_SECTOR_COLORS = [
  '#ff1e1e',
  '#1fb4f0',
  '#ffd400',
  '#ff2fc4',
  '#21e36f',
  '#ff8c00',
  '#9a5cff',
  '#00e5d4',
]

export const MAP_STYLE = {
  edgeWidth: 36,
  roadWidth: 30,
  centreWidth: 6,
  edgeColor: '#4b4b57',
  roadColor: '#15151e',
}

export const ICON_STYLE = { size: 100, stroke: 5, gap: 2.5 }

const BRIDGE_HEIGHT = 4
const MAP_SIZE = 1000
const MAP_PADDING = 80
const MARKER_OFFSET = 46
const ICON_PADDING = 8
const SEAM_BLEND = 150
const SHARED_GOAL_DISTANCE = 32
const SHARED_GOAL_HEIGHT = 8

export function formatLength(meters: number): string {
  if (meters < 1000) return `${meters} m`
  return `${(meters / 1000).toLocaleString('nb-NO', { maximumFractionDigits: 2 })} km`
}

export function sectorColor(sector: number): string {
  return MINIMAP_SECTOR_COLORS[sector % MINIMAP_SECTOR_COLORS.length]
}

function sectorsOf(route: RoutePoint[]): number[] {
  let sector = 0
  return route.map(({ kind }) => {
    const current = sector
    if (kind === 'checkpoint') sector++
    return current
  })
}

export function sectorLengths(route: RoutePoint[]): number[] {
  const sectors = sectorsOf(route)
  const lengths: number[] = []
  route.forEach(({ distanceM }, i) => {
    if (i > 0) lengths[sectors[i]] = (lengths[sectors[i]] ?? 0) + distanceM
  })
  return lengths.map(Math.round)
}

function sharesGoal(route: RoutePoint[]): boolean {
  const first = route[0]
  const last = route.at(-1) ?? first
  return (
    Math.hypot(first.x - last.x, first.z - last.z) < SHARED_GOAL_DISTANCE &&
    Math.abs(first.y - last.y) < SHARED_GOAL_HEIGHT
  )
}

function flatten(route: RoutePoint[]): Point[] {
  const sectors = sectorsOf(route)
  const points = route.map(({ x, y, z }, i) => ({
    x,
    y: z,
    height: y,
    sector: sectors[i],
  }))
  return sharesGoal(route) ? closeLoop(points) : points
}

function closeLoop(points: Point[]): Point[] {
  const first = points[0]
  const last = points.at(-1) ?? first
  const walked = distances(points)
  const total = walked.at(-1) ?? 0
  const blend = Math.min(SEAM_BLEND, total / 4)
  return points.map((point, i) => {
    const weight = Math.max(1 - (total - walked[i]) / (blend || 1), 0)
    return {
      ...point,
      x: point.x + (first.x - last.x) * weight,
      y: point.y + (first.y - last.y) * weight,
      height: point.height + (first.height - last.height) * weight,
    }
  })
}

function rotate(points: Point[], degrees: number): Point[] {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return points.map(p => ({
    ...p,
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  }))
}

function bounds(points: Point[], degrees = 0) {
  const radians = (degrees * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of points) {
    const x = p.x * cos - p.y * sin
    const y = p.x * sin + p.y * cos
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  return { minX, minY, width: maxX - minX, height: maxY - minY }
}

function hullSide(sorted: Point[]): Point[] {
  const side: Point[] = []
  for (const p of sorted) {
    while (side.length > 1) {
      const [a, b] = side.slice(-2)
      if (cross(b.x - a.x, b.y - a.y, p.x - a.x, p.y - a.y) > 0) break
      side.pop()
    }
    side.push(p)
  }
  return side
}

function convexHull(points: Point[]): Point[] {
  const sorted = points.toSorted((a, b) => a.x - b.x || a.y - b.y)
  return [...hullSide(sorted), ...hullSide(sorted.toReversed())]
}

function landscape(points: Point[]): Point[] {
  const hull = convexHull(points)
  let best: number | undefined
  let bestHeight = Infinity
  for (let step = 0; step < 360; step++) {
    const { width, height } = bounds(hull, step / 2)
    if (width >= height && height < bestHeight - 0.5) {
      best = step / 2
      bestHeight = height
    }
  }
  return best === undefined ? points : rotate(points, best)
}

function fit(points: Point[], size: number, padding: number) {
  const { minX, minY, width, height } = bounds(points)
  const scale = (size - padding * 2) / Math.max(width, height, 1)
  return {
    width: width * scale + padding * 2,
    height: height * scale + padding * 2,
    path: points.map(p => ({
      ...p,
      x: padding + (p.x - minX) * scale,
      y: padding + (p.y - minY) * scale,
    })),
  }
}

function projection(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)
  return Math.min(Math.max(t, 0), 1)
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const t = projection(p, a, b)
  return Math.hypot(p.x - a.x - (b.x - a.x) * t, p.y - a.y - (b.y - a.y) * t)
}

function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points
  const first = points[0]
  const last = points.at(-1) ?? first
  let index = 0
  let max = 0
  for (let i = 1; i < points.length - 1; i++) {
    const expected =
      first.height +
      (last.height - first.height) * projection(points[i], first, last)
    const error = Math.max(
      distanceToSegment(points[i], first, last),
      Math.abs(points[i].height - expected)
    )
    if (error > max) {
      max = error
      index = i
    }
  }
  if (max <= tolerance) return [first, last]
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ]
}

function sectorPaths(path: Point[]): Point[][] {
  const paths: Point[][] = []
  path.forEach((point, i) => {
    const current = paths.at(-1)
    if (current && current[0].sector === point.sector) current.push(point)
    else
      paths.push(
        i > 0 ? [{ ...path[i - 1], sector: point.sector }, point] : [point]
      )
  })
  return paths
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function distances(path: Point[]): number[] {
  let total = 0
  return path.map((p, i) =>
    i === 0
      ? 0
      : (total += Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y))
  )
}

type Crossing = { distance: number; height: number }

function crossings(path: Point[]): Crossing[] {
  const found: Crossing[] = []
  const walked = distances(path)
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]
    const b = path[i + 1]
    for (let j = i + 2; j < path.length - 1; j++) {
      const c = path[j]
      const d = path[j + 1]
      const denominator = cross(b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y)
      if (denominator === 0) continue
      const t = cross(c.x - a.x, c.y - a.y, d.x - c.x, d.y - c.y) / denominator
      const u = cross(c.x - a.x, c.y - a.y, b.x - a.x, b.y - a.y) / denominator
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue
      const first = a.height + (b.height - a.height) * t
      const second = c.height + (d.height - c.height) * u
      if (Math.abs(first - second) < BRIDGE_HEIGHT) continue
      found.push(
        first > second
          ? {
              distance: walked[i] + (walked[i + 1] - walked[i]) * t,
              height: first,
            }
          : {
              distance: walked[j] + (walked[j + 1] - walked[j]) * u,
              height: second,
            }
      )
    }
  }
  return found
}

function pointAt(path: Point[], walked: number[], distance: number): Point {
  const i = Math.max(
    walked.findIndex(w => w >= distance),
    1
  )
  const a = path[i - 1]
  const b = path[i]
  const f = (distance - walked[i - 1]) / (walked[i] - walked[i - 1] || 1)
  return { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}

function between(path: Point[], from: number, to: number): Point[] {
  const walked = distances(path)
  const start = Math.max(from, 0)
  const end = Math.min(to, walked.at(-1) ?? 0)
  return [
    pointAt(path, walked, start),
    ...path.filter((_, i) => walked[i] > start && walked[i] < end),
    pointAt(path, walked, end),
  ]
}

function around(path: Point[], center: number, reach: number): Point[] {
  return between(path, center - reach, center + reach)
}

function heading(path: Point[], index: number, step: number): number {
  const a = path[index]
  let b = a
  for (let i = index + step; i >= 0 && i < path.length; i += step) {
    b = path[i]
    if (Math.hypot(b.x - a.x, b.y - a.y) > 4) break
  }
  const angle = Math.atan2(b.y - a.y, b.x - a.x)
  return step > 0 ? angle : angle + Math.PI
}

function clearance(path: Point[], point: Point): number {
  return Math.min(
    ...path.slice(1).map((b, i) => distanceToSegment(point, path[i], b))
  )
}

function arrow(path: Point[]) {
  const walked = distances(path)
  const found = walked.findIndex(w => w >= MARKER_OFFSET * 1.6)
  const index = found === -1 ? path.length - 1 : found
  const angle = heading(path, index, 1)
  const [left, right] = [1, -1].map(side => ({
    ...path[index],
    x: path[index].x - Math.sin(angle) * MARKER_OFFSET * side,
    y: path[index].y + Math.cos(angle) * MARKER_OFFSET * side,
  }))
  const best = clearance(path, left) >= clearance(path, right) ? left : right
  return { x: best.x, y: best.y, angle: degrees(angle) }
}

function degrees(radians: number): number {
  return (radians * 180) / Math.PI
}

function goalLines(path: Point[], shared: boolean): MapLayer[] {
  const first = path[0]
  const last = path.at(-1) ?? first
  const lines = [
    { point: first, angle: heading(path, 0, 1), checkered: shared },
  ]
  if (!shared)
    lines.push({
      point: last,
      angle: heading(path, path.length - 1, -1),
      checkered: true,
    })
  return lines.map(({ point, angle, checkered }) => ({
    kind: 'goal',
    height: point.height + BRIDGE_HEIGHT / 2,
    line: { x: point.x, y: point.y, angle: degrees(angle), checkered },
  }))
}

export function drawMap(route: RoutePoint[]): MapDrawing | undefined {
  if (route.length < 2) return undefined
  const points = flatten(route)
  if (points.length < 2) return undefined
  const { width, height, path } = fit(landscape(points), MAP_SIZE, MAP_PADDING)
  const { edgeWidth, roadWidth } = MAP_STYLE
  const bridges = crossings(path).map(({ distance, height }): MapLayer => ({
    kind: 'bridge',
    height,
    deck: around(path, distance, edgeWidth * 2),
    centre: sectorPaths(around(path, distance, edgeWidth * 2 + roadWidth)),
  }))
  return {
    width,
    height,
    road: path,
    centre: sectorPaths(path),
    layers: [...bridges, ...goalLines(path, sharesGoal(route))].sort(
      (a, b) => a.height - b.height
    ),
    arrow: arrow(path),
  }
}

const icons = new WeakMap<RoutePoint[], IconDrawing | undefined>()

export function drawIcon(route: RoutePoint[]): IconDrawing | undefined {
  if (!icons.has(route)) icons.set(route, createIcon(route))
  return icons.get(route)
}

function createIcon(route: RoutePoint[]): IconDrawing | undefined {
  if (route.length < 2) return undefined
  const points = landscape(flatten(route))
  if (points.length < 2) return undefined
  const { size, stroke, gap } = ICON_STYLE
  const { width, height } = bounds(points)
  const outline = simplify(points, Math.max(width, height) / 250)
  const fitted = fit(outline, size, ICON_PADDING)
  const dx = (size - fitted.width) / 2
  const dy = (size - fitted.height) / 2
  const path = fitted.path.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }))
  const total = distances(path).at(-1) ?? 0
  const cut = stroke / 2 + gap + 1
  const reach = cut + stroke
  const bridges = crossings(path)
    .map(({ distance }) => distance)
    .sort((a, b) => a - b)
  const edges = [0, ...bridges.flatMap(d => [d - reach, d + reach]), total]
  return {
    pieces: edges
      .flatMap((from, k) => (k % 2 === 0 ? [[from, edges[k + 1]]] : []))
      .filter(([from, to]) => to > from)
      .map(([from, to]) => between(path, from, to)),
    gaps: bridges.map(center => around(path, center, cut)),
    decks: bridges.map(center => around(path, center, reach)),
  }
}
