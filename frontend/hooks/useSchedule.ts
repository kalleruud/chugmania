import { useData } from '@/contexts/DataContext'
import type { TournamentSchedule } from '@common/models/tournament'
import { createContext, useContext, useEffect, useState } from 'react'

export const PreviewScheduleContext = createContext<
  TournamentSchedule | null | undefined
>(undefined)

const UPDATE_INTERVAL_MS = 15_000

export function useSchedule(session: string | null) {
  const { tournaments } = useData()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), UPDATE_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [])

  const preview = useContext(PreviewScheduleContext)
  const schedule =
    preview !== undefined
      ? preview
      : tournaments?.find(tournament => tournament.config.session === session)
          ?.schedule
  if (!schedule) return undefined

  const { startsAt, lateAfter, endsAt, pace } = schedule
  const delay = Math.max(0, now - lateAfter)

  function getStart(match: string): number | undefined {
    const start = startsAt[match]
    if (!start) return undefined
    return start > lateAfter ? start + delay : start
  }

  return { now, pace, endsAt: endsAt + delay, getStart }
}
