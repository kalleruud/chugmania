import { useData } from '@/contexts/DataContext'
import { useEffect, useState } from 'react'

const UPDATE_INTERVAL_MS = 15_000

export function useSchedule(session: string | null) {
  const { tournaments } = useData()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), UPDATE_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [])

  const schedule = tournaments?.find(
    tournament => tournament.config.session === session
  )?.schedule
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
