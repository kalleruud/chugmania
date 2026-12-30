import { useConnection } from '@/contexts/ConnectionContext'
import type { BroadcastTiming } from '@common/models/broadcast'
import type { ErrorResponse, SuccessResponse } from '@common/models/socket.io'
import { tryCatchAsync } from '@common/utils/try-catch'
import { useEffect, useRef, useState } from 'react'
import { useAnimationTime } from './useAnimationTime'

const REQUEST_TIMEOUT_MS = 10_000
const RETRY_MS = 2_000
const MAX_RETRY_MS = 30_000

type ClockResponse = SuccessResponse &
  Pick<BroadcastTiming, 'capture' | 'elapsed' | 'running'>

// Must emit once, at once: the socket's timeout only covers its next emit.
export type BroadcastRequest<T> = (
  socket: ReturnType<typeof useConnection>['socket'],
  id: string
) => Promise<ErrorResponse | T>

type Snapshot<T> = {
  data: T
  startedAt: number
  connection: string | undefined
}

type Failure = { message?: string }

type Problem = 'offline' | 'retrying'

type BroadcastResult<T> = {
  broadcast: T | undefined
  problem: Problem | undefined
  message: string | undefined
}

function isSameRun(a: ClockResponse, b: ClockResponse): boolean {
  return a.running && b.running && a.capture === b.capture
}

// Holds state for one entry id and one kind of request, so its component needs a `key` when either changes.
// Refetches when `entry` or `request` is replaced, so pass the listed entry and a stable function.
export function useBroadcast<T extends ClockResponse>(
  entry: { id: string },
  request: BroadcastRequest<T>
): BroadcastResult<T> {
  const { socket, isConnected } = useConnection()
  const [snapshot, setSnapshot] = useState<Snapshot<T>>()
  const [failure, setFailure] = useState<Failure>()
  const failures = useRef(0)
  const lastRequest = useRef(0)
  const lastAnswered = useRef(0)

  function showSnapshot(data: T) {
    const next: Snapshot<T> = {
      data,
      startedAt: performance.now() - data.elapsed,
      connection: socket.id,
    }
    setSnapshot(previous =>
      previous && isSameRun(previous.data, data)
        ? { ...next, startedAt: Math.min(previous.startedAt, next.startedAt) }
        : next
    )
  }

  useEffect(() => {
    if (!isConnected) return
    const { id } = entry
    let isCurrent = true
    let timer: ReturnType<typeof setTimeout> | undefined

    async function load() {
      const order = ++lastRequest.current
      const { data: response } = await tryCatchAsync(
        request(socket.timeout(REQUEST_TIMEOUT_MS), id)
      )
      if (order < lastAnswered.current) return
      if (response) lastAnswered.current = order
      if (response?.success) {
        failures.current = 0
        setFailure(undefined)
        showSnapshot(response)
        return
      }
      setFailure({ message: response?.message })
      if (!isCurrent) return
      const delay = Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** failures.current++)
      timer = setTimeout(load, delay)
    }

    void load()
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [entry, request, isConnected, socket])

  function getProblem(): Problem | undefined {
    if (!isConnected) return 'offline'
    const isStale = !!snapshot && snapshot.connection !== socket.id
    return failure || isStale ? 'retrying' : undefined
  }

  const problem = getProblem()
  const now = useAnimationTime(!problem && !!snapshot?.data.running)

  function getBroadcast(): T | undefined {
    if (!snapshot?.data.running) return snapshot?.data
    const { data, startedAt } = snapshot
    return { ...data, elapsed: Math.max(data.elapsed, now - startedAt) }
  }

  return {
    broadcast: getBroadcast(),
    problem,
    message: failure?.message,
  }
}
