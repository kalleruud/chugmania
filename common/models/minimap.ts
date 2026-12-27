export type RoutePointKind = 'start' | 'checkpoint' | 'lap' | 'finish' | 'point'

export type RoutePoint = {
  x: number
  y: number
  z: number
  distanceM: number
  kind: RoutePointKind
}

export type TrackMetadata = {
  lengthM: number
  topSpeedKmh: number
  raceTimeMs: number | null
  respawns: number | null
  route: RoutePoint[]
}

export type TimeRecord = {
  durationMs: number
  user: string
}

export type SectorRecord = TimeRecord & { sector: number }

export type TrackRecords = {
  sectors: SectorRecord[]
  bestLap: TimeRecord | null
}

export type TrackSectorsResponse = { success: true } & TrackRecords
