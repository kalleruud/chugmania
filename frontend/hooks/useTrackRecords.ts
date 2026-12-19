import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import type { TrackRecords } from '@common/models/minimap'
import { useEffect, useState } from 'react'

const EMPTY: TrackRecords = {
  sectors: [],
  bestLap: null,
  personalSectors: [],
  personalLaps: [],
}

export function useTrackRecords(track: string | undefined): TrackRecords {
  const { socket } = useConnection()
  const { timeEntries, matches } = useData()
  const [records, setRecords] = useState<TrackRecords>(EMPTY)

  useEffect(() => {
    if (!track) return
    let active = true
    void socket
      .emitWithAck('get_track_sectors', { type: 'TrackSectorsRequest', track })
      .then(response => {
        if (!active || !response.success) return
        const { success: _, ...rest } = response
        setRecords(rest)
      })
    return () => {
      active = false
    }
  }, [socket, track, timeEntries, matches])

  return track ? records : EMPTY
}
