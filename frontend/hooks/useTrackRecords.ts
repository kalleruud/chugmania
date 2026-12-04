import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import type { SectorRecord, TimeRecord } from '@common/models/minimap'
import { useEffect, useState } from 'react'

type TrackRecords = { sectors: SectorRecord[]; bestLap: TimeRecord | null }

export function useTrackRecords(track: string): TrackRecords {
  const { socket } = useConnection()
  const { timeEntries, matches } = useData()
  const [records, setRecords] = useState<TrackRecords>({
    sectors: [],
    bestLap: null,
  })

  useEffect(() => {
    let active = true
    void socket
      .emitWithAck('get_track_sectors', { type: 'TrackSectorsRequest', track })
      .then(response => {
        if (!active || !response.success) return
        setRecords({ sectors: response.sectors, bestLap: response.bestLap })
      })
    return () => {
      active = false
    }
  }, [socket, track, timeEntries, matches])

  return records
}
