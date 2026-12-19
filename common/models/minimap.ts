import { isRecord } from '../utils/utils'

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

export type TrackSectorsRequest = {
  type: 'TrackSectorsRequest'
  track: string
}

export function isTrackSectorsRequest(
  data: unknown
): data is TrackSectorsRequest {
  return (
    isRecord(data) &&
    data.type === 'TrackSectorsRequest' &&
    typeof data.track === 'string'
  )
}

export type TimeRecord = {
  durationMs: number
  user: string
}

export type SectorRecord = TimeRecord & { sector: number }

export type TrackRecords = {
  sectors: SectorRecord[]
  bestLap: TimeRecord | null
  personalSectors: SectorRecord[]
  personalLaps: TimeRecord[]
}

export type TrackSectorsResponse = { success: true } & TrackRecords
