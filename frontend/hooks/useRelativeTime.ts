import { formatRelativeTime } from '@common/utils/date'
import { useEffect, useState } from 'react'

interface UseRelativeTimeProps {
  date: Date | string
  updateInterval?: number
}

export function useRelativeTime({
  date,
  updateInterval = 30_000,
}: UseRelativeTimeProps): string {
  const time = new Date(date).getTime()
  const [relativeTime, setRelativeTime] = useState(() =>
    formatRelativeTime(new Date(time))
  )

  useEffect(() => {
    const update = () => setRelativeTime(formatRelativeTime(new Date(time)))
    update()
    const interval = setInterval(update, updateInterval)

    return () => clearInterval(interval)
  }, [time, updateInterval])

  return relativeTime
}
