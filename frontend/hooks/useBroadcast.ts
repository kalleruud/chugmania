import { useConnection } from '@/contexts/ConnectionContext'
import type { Match, MatchBroadcast } from '@common/models/match'
import { useEffect, useRef, useState } from 'react'

export function useBroadcast(match: Match | undefined) {
  const { socket, isConnected } = useConnection()
  const [snapshot, setSnapshot] = useState<{
    key: string
    data: MatchBroadcast
    received: number
  }>()
  const [error, setError] = useState(false)
  const [now, setNow] = useState(0)
  const [retry, setRetry] = useState(0)
  const requested = useRef(0)
  const applied = useRef(0)
  useEffect(() => {
    if (!match || !isConnected) return
    const request = ++requested.current
    const { id } = match
    const key = `${id}:${match.webhookCapture}`
    let timer: ReturnType<typeof setTimeout> | undefined
    const reply = socket.emitWithAck('get_match_broadcast', {
      type: 'MatchBroadcastRequest',
      id,
    })
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), 10_000)
    })
    void Promise.race([reply, timeout])
      .then(response => {
        clearTimeout(timer)
        if (request < applied.current) return
        applied.current = request
        if (!response.success) {
          setError(true)
          return
        }
        setError(false)
        const received = performance.now()
        setSnapshot(previous => {
          if (
            previous?.key !== key ||
            !previous.data.running ||
            !response.running
          )
            return { key, data: response, received }
          const shown = previous.data.elapsed + received - previous.received
          const elapsed = Math.max(response.elapsed, shown)
          return { key, data: { ...response, elapsed }, received }
        })
      })
      .catch(() => {
        if (request < requested.current) return
        setError(true)
        timer = setTimeout(() => setRetry(count => count + 1), 2000)
      })
    return () => clearTimeout(timer)
  }, [match, isConnected, socket, retry])
  const current =
    match && snapshot?.key === `${match.id}:${match.webhookCapture}`
      ? snapshot
      : undefined
  useEffect(() => {
    if (!current?.data.running || !isConnected) return
    let frame = 0
    const tick = () => {
      setNow(performance.now())
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [current, isConnected])
  const elapsed = current
    ? current.data.elapsed +
      (current.data.running ? Math.max(0, now - current.received) : 0)
    : 0
  return { data: current?.data, elapsed, error: error || !isConnected }
}
