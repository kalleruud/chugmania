import { useConnection } from '@/contexts/ConnectionContext'
import type { Match, MatchBroadcast } from '@common/models/match'
import { useEffect, useRef, useState } from 'react'

export function useBroadcast(match: Match | undefined) {
  const { socket, isConnected } = useConnection()
  const [snapshot, setSnapshot] = useState<{
    id: string
    data: MatchBroadcast
    received: number
    connection: string | undefined
  }>()
  const [error, setError] = useState(false)
  const [message, setMessage] = useState<string>()
  const [now, setNow] = useState(0)
  const [retry, setRetry] = useState(0)
  const requested = useRef(0)
  const applied = useRef(0)
  const failures = useRef(0)
  useEffect(() => {
    if (!match || !isConnected) return
    const request = ++requested.current
    const { id } = match
    let timer: ReturnType<typeof setTimeout> | undefined
    let disposed = false
    const fail = (reason?: string) => {
      if (request < applied.current) return
      setError(true)
      setMessage(reason)
      if (disposed || request !== requested.current) return
      const delay = Math.min(30_000, 2000 * 2 ** failures.current++)
      timer = setTimeout(() => setRetry(count => count + 1), delay)
    }
    socket.timeout(10_000)
    void socket
      .emitWithAck('get_match_broadcast', { type: 'MatchBroadcastRequest', id })
      .then(response => {
        if (request < applied.current) return
        applied.current = request
        if (!response.success) {
          fail(response.message)
          return
        }
        setError(false)
        failures.current = 0
        const received = performance.now()
        const connection = socket.id
        setSnapshot(previous => {
          if (
            previous?.id !== id ||
            previous.data.match.webhookCapture !==
              response.match.webhookCapture ||
            !previous.data.running ||
            !response.running
          )
            return { id, data: response, received, connection }
          const shown = previous.data.elapsed + received - previous.received
          const elapsed = Math.max(response.elapsed, shown)
          return {
            id,
            data: { ...response, elapsed },
            received,
            connection,
          }
        })
      })
      .catch(() => fail())
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [match, isConnected, socket, retry])
  const current = match && snapshot?.id === match.id ? snapshot : undefined
  const stale = !!current && current.connection !== socket.id
  useEffect(() => {
    if (!current?.data.running || !isConnected || error || stale) return
    let frame = 0
    const tick = () => {
      setNow(performance.now())
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [current, isConnected, error, stale])
  const elapsed = current
    ? current.data.elapsed +
      (current.data.running ? Math.max(0, now - current.received) : 0)
    : 0
  return {
    data: current?.data,
    elapsed,
    error: error || stale || !isConnected,
    offline: !isConnected,
    message,
  }
}
