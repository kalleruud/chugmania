import { useConnection } from '@/contexts/ConnectionContext'
import type { Match, MatchBroadcast } from '@common/models/match'
import { useEffect, useRef, useState } from 'react'

function snapshotKey(id: string, capture: string | null, cancelled: boolean) {
  return `${id}:${capture}:${cancelled}`
}

export function useBroadcast(match: Match | undefined) {
  const { socket, isConnected } = useConnection()
  const [snapshot, setSnapshot] = useState<{
    key: string
    data: MatchBroadcast
    received: number
    connection: string | undefined
  }>()
  const [error, setError] = useState(false)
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
    const fail = () => {
      if (disposed || request !== requested.current) return
      setError(true)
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
          fail()
          return
        }
        setError(false)
        failures.current = 0
        const received = performance.now()
        const key = snapshotKey(id, response.capture, response.cancelled)
        const connection = socket.id
        setSnapshot(previous => {
          if (
            previous?.key !== key ||
            !previous.data.running ||
            !response.running
          )
            return { key, data: response, received, connection }
          const shown = previous.data.elapsed + received - previous.received
          const elapsed = Math.max(response.elapsed, shown)
          return {
            key,
            data: { ...response, elapsed },
            received,
            connection,
          }
        })
      })
      .catch(() => {
        if (request < requested.current) return
        fail()
      })
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [match, isConnected, socket, retry])
  const cancelled = match?.status === 'cancelled'
  const latest = match && snapshotKey(match.id, match.webhookCapture, cancelled)
  const pending = match && snapshotKey(match.id, null, cancelled)
  const current =
    snapshot && (snapshot.key === latest || snapshot.key === pending)
      ? snapshot
      : undefined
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
    pending: !!current && current.key !== latest,
  }
}
