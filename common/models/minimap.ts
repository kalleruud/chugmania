import type { trackRoutePoints } from '../../backend/database/schema'
import { isRecord } from '../utils/utils'

export type RoutePointKind = 'start' | 'checkpoint' | 'lap' | 'finish' | 'point'

export const routePointFields = [
  'x',
  'y',
  'z',
  'distanceM',
  'kind',
] satisfies (keyof typeof trackRoutePoints.$inferSelect)[]
export type RoutePoint = Pick<
  typeof trackRoutePoints.$inferSelect,
  (typeof routePointFields)[number]
>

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

export type TrackSectorsResponse = {
  success: true
  sectors: SectorRecord[]
  bestLap: TimeRecord | null
}
