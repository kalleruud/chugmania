import { useEffect, useState } from 'react'

export function useAnimationTime(isRunning: boolean): number {
  const [now, setNow] = useState(0)

  useEffect(() => {
    if (!isRunning) return
    let frame = requestAnimationFrame(function tick() {
      setNow(performance.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [isRunning])

  return now
}
