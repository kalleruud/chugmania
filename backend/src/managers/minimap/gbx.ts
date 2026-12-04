import { inflateSync } from 'node:zlib'
import { lzoDecompress } from './lzo'

export type GhostSample = { time: number; x: number; y: number; z: number }

export type Ghost = {
  raceTime: number | null
  respawns: number | null
  checkpoints: number[]
  samples: GhostSample[]
}

const MAX_BODY_SIZE = 64_000_000
const VEHICLE_VIS = 0x0a018000
const UNUSED_MOBIL = 0xffffffff

class Reader {
  private readonly view: DataView
  readonly bytes: Uint8Array
  offset: number

  constructor(bytes: Uint8Array, offset = 0) {
    this.bytes = bytes
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.offset = offset
  }

  get remaining(): number {
    return this.bytes.length - this.offset
  }

  private take(size: number): number {
    if (size < 0 || this.offset + size > this.bytes.length)
      throw new Error('Unexpected end of GBX data')
    const at = this.offset
    this.offset += size
    return at
  }

  u8(): number {
    return this.view.getUint8(this.take(1))
  }

  u32(): number {
    return this.view.getUint32(this.take(4), true)
  }

  i32(): number {
    return this.view.getInt32(this.take(4), true)
  }

  f32(): number {
    return this.view.getFloat32(this.take(4), true)
  }

  bytesOf(size: number): Uint8Array {
    const at = this.take(size)
    return this.bytes.subarray(at, at + size)
  }

  data(): Uint8Array {
    return this.bytesOf(this.u32())
  }

  ints(count: number): number[] {
    return Array.from({ length: this.fits(count, 4) }, () => this.i32())
  }

  fits(count: number, minSize: number): number {
    if (count < 0 || count * minSize > this.remaining)
      throw new Error('Invalid GBX count')
    return count
  }
}

function findAll(bytes: Uint8Array, pattern: number[]): number[] {
  const haystack = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length)
  const needle = Buffer.from(pattern)
  const found: number[] = []
  let at = haystack.indexOf(needle)
  while (at >= 0) {
    found.push(at)
    at = haystack.indexOf(needle, at + 1)
  }
  return found
}

function le(value: number): number[] {
  return [value & 255, (value >> 8) & 255, (value >> 16) & 255, value >>> 24]
}

function body(file: Uint8Array): Uint8Array {
  const r = new Reader(file)
  const magic = new TextDecoder().decode(r.bytesOf(3))
  if (magic !== 'GBX') throw new Error('Not a GBX file')
  const version = r.u8() | (r.u8() << 8)
  if (version < 6) throw new Error('Unsupported GBX version')
  r.bytesOf(2)
  const compression = String.fromCodePoint(r.u8())
  r.bytesOf(1)
  r.u32()
  r.bytesOf(r.u32())
  r.u32()
  if (r.u32() !== 0) throw new Error('GBX references are not supported')
  if (compression === 'U') return r.bytesOf(r.remaining)
  const size = r.u32()
  if (size <= 0 || size > MAX_BODY_SIZE) throw new Error('Invalid GBX body')
  return lzoDecompress(r.bytesOf(r.u32()), size)
}

function skippable(data: Uint8Array, chunkId: number): Reader | undefined {
  for (const at of findAll(data, [...le(chunkId), ...le(0x534b4950)])) {
    const r = new Reader(data, at + 8)
    const size = r.u32()
    if (size >= 4 && size <= r.remaining) return new Reader(r.bytesOf(size))
  }
  return undefined
}

function checkpoints(data: Uint8Array): number[] {
  const r = skippable(data, 0x0309200b)
  if (!r) return []
  return Array.from({ length: r.fits(r.u32(), 8) }, () => {
    const time = r.i32()
    r.i32()
    return time
  })
}

function integer(data: Uint8Array, chunkId: number): number | null {
  const value = skippable(data, chunkId)?.i32()
  return value === undefined || value < 0 ? null : value
}

function vec3_9(sample: Uint8Array): [number, number, number] {
  const coord = (i: number) =>
    ((sample[i] << 16) | (sample[i + 2] << 8) | sample[i + 1]) * 0.002 -
    0x800000 * 0.002
  return [coord(0), coord(3), coord(6)]
}

function inflated(chunk: Reader): Reader | undefined {
  const size = chunk.u32()
  const compressed = chunk.data()
  if (size <= 0 || size > MAX_BODY_SIZE) return undefined
  const bytes = inflateSync(compressed, { maxOutputLength: size })
  return bytes.length === size ? new Reader(bytes) : undefined
}

function legacySamples(data: Uint8Array): GhostSample[] | undefined {
  for (const at of findAll(data, le(0x0303f006))) {
    const { data: samples } = tryParse(() => {
      const chunk = new Reader(data, at + 4)
      if (chunk.u32() > 10) return undefined
      const states = inflated(chunk)
      return states && readLegacyStates(states)
    })
    if (samples) return samples
  }
  return undefined
}

function accumulate(deltas: number[]): number[] {
  let time = 0
  return deltas.map(delta => (time += delta))
}

function readLegacyStates(r: Reader): GhostSample[] | undefined {
  const mobil = r.u32()
  if (mobil === UNUSED_MOBIL) return undefined
  const fixed = r.u32() !== 0
  r.i32()
  const period = r.i32()
  const version = r.i32()
  if (version >= 17) return undefined
  const states = r.data()
  const count = r.i32()
  if (count <= 1 || count > states.length) return undefined
  r.i32()
  const stride = r.i32()
  const sizes = stride === -1 ? r.ints(count - 1) : []
  const times = fixed
    ? Array.from({ length: count }, (_, i) => i * period)
    : accumulate(r.ints(r.u32()))
  if (times.length !== count) return undefined

  const samples: GhostSample[] = []
  let offset = 0
  for (let i = 0; i < count; i++) {
    const size = stride === -1 ? (sizes[i] ?? states.length - offset) : stride
    const state = states.subarray(offset, offset + size)
    offset += size
    const isPacked = version === 6 || version === 13
    if (state.length < (isPacked ? 9 : 12)) continue
    const [x, y, z] = isPacked
      ? vec3_9(state)
      : (() => {
          const s = new Reader(state)
          return [s.f32(), s.f32(), s.f32()]
        })()
    samples.push({ time: times[i], x, y, z })
  }
  return samples
}

function recordSamples(data: Uint8Array): GhostSample[] | undefined {
  for (const at of findAll(data, [...le(0x0911f000), ...le(0x0911f000)])) {
    const { data: samples } = tryParse(() => {
      const chunk = new Reader(data, at + 8)
      const version = chunk.u32()
      if (version < 5 || version > 20) return undefined
      const record = inflated(chunk)
      return record && readRecord(record, version)
    })
    if (samples) return samples
  }
  return undefined
}

function readRecord(r: Reader, version: number): GhostSample[] | undefined {
  r.i32()
  r.i32()
  const classes = Array.from({ length: r.fits(r.u32(), 20) }, () => {
    const classId = r.u32()
    r.ints(3)
    r.data()
    r.i32()
    return classId
  })
  const noticeSize = version >= 4 ? 12 : 8
  r.bytesOf(r.fits(r.u32(), noticeSize) * noticeSize)

  let hasNext = r.u8() !== 0
  while (hasNext) {
    const type = r.i32()
    r.ints(version >= 6 ? 4 : 3)
    const deltas = version < 11 ? readDeltas(r) : readEncodedDeltas(r)
    if (classes[type] === VEHICLE_VIS) return deltas.flatMap(visSample)
    hasNext = r.u8() !== 0
    if (version >= 2)
      while (r.u8() !== 0) {
        r.ints(2)
        r.data()
      }
  }
  return undefined
}

type Delta = { time: number; data: Uint8Array }

function readDeltas(r: Reader): Delta[] {
  const deltas: Delta[] = []
  while (r.u8() !== 0) deltas.push({ time: r.i32(), data: r.data() })
  return deltas
}

function readEncodedDeltas(r: Reader): Delta[] {
  const count = r.i32()
  if (count <= 0) return []
  const size = r.i32()
  r.fits(count, Math.max(size, 0) + 4)
  const deltas = accumulate(r.ints(count)).map(time => ({
    time,
    data: new Uint8Array(size),
  }))
  for (let column = 0; column < size; column++) {
    const slice = r.bytesOf(count)
    let value = 0
    for (let row = 0; row < count; row++) {
      value = (value + slice[row]) & 255
      deltas[row].data[column] = value
    }
  }
  return deltas
}

function visSample({ time, data }: Delta): GhostSample[] {
  if (data.length < 59) return []
  const r = new Reader(data, 47)
  return [{ time, x: r.f32(), y: r.f32(), z: r.f32() }]
}

function tryParse<T>(parse: () => T): { data: T | undefined } {
  try {
    return { data: parse() }
  } catch {
    return { data: undefined }
  }
}

function containsText(bytes: Uint8Array, text: string): boolean {
  return findAll(bytes, [...new TextEncoder().encode(text)]).length > 0
}

export function readGhost(file: Uint8Array, mapUid: string): Ghost | undefined {
  const data = body(file)
  if (!mapUid || (!containsText(file, mapUid) && !containsText(data, mapUid)))
    return undefined
  const samples = legacySamples(data) ?? recordSamples(data)
  if (!samples || samples.length < 2) return undefined
  return {
    raceTime: integer(data, 0x03092005),
    respawns: integer(data, 0x03092008),
    checkpoints: checkpoints(data),
    samples,
  }
}
