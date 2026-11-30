import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  RECYCLE_MAX_PAGE_SIZE,
  RECYCLE_PAGE_SIZE,
  type RecycleItem,
  type RecycleRecord,
  type RecycleRequest,
  type RecycleTable,
} from '@common/models/recycleBin'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

const pageRoutes: Partial<Record<RecycleTable, string>> = {
  users: 'users',
  tracks: 'tracks',
  sessions: 'sessions',
}

export function recycleKey(item: Pick<RecycleItem, 'table' | 'id'>) {
  return `${item.table}:${item.id}`
}

export function recycleLink(table: RecycleTable, id: string) {
  const route = pageRoutes[table]
  return route ? `/${route}/${id}` : undefined
}

function recordLinks(item: RecycleItem, { record, relations }: RecycleRecord) {
  const links: Record<string, string> = {}
  const own = recycleLink(item.table, item.id)
  if (own) links.id = own
  for (const [field, table] of Object.entries(relations)) {
    const value = record[field]
    const link = typeof value === 'string' && recycleLink(table, value)
    if (link) links[field] = link
  }
  return links
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export type RecycleDetails = {
  item: RecycleItem
  record?: Record<string, unknown>
  links?: Record<string, string>
  error?: string
}

export function useRecycleBin() {
  const { socket } = useConnection()
  const [items, setItems] = useState<RecycleItem[]>([])
  const [total, setTotal] = useState<number>()
  const [error, setError] = useState<string>()
  const [isLoading, setIsLoading] = useState(false)
  const [pending, setPending] = useState<string[]>([])
  const [details, setDetails] = useState<RecycleDetails>()
  const loaded = useRef(0)
  const loading = useRef(false)
  const generation = useRef(0)
  const mutations = useRef(0)
  const selected = useRef<RecycleItem>(undefined)

  const fetchPage = useCallback(
    async (offset: number, limit: number) => {
      const response = await socket.emitWithAck('get_recycle_bin', {
        offset,
        limit,
      })
      if (!response.success) throw new Error(response.message)
      return {
        total: response.total,
        items: response.items.map(item => ({
          ...item,
          deletedAt: new Date(item.deletedAt),
        })),
      }
    },
    [socket]
  )

  const loadDetails = useCallback(
    async (item: RecycleItem) => {
      try {
        const response = await socket.emitWithAck('get_recycle_record', {
          table: item.table,
          id: item.id,
        })
        if (!response.success) throw new Error(response.message)
        if (selected.current !== item) return
        setDetails({
          item,
          record: response.record,
          links: recordLinks(item, response),
        })
      } catch (error) {
        if (selected.current === item)
          setDetails({ item, error: errorMessage(error) })
      }
    },
    [socket]
  )

  const reload = useCallback(async () => {
    const run = ++generation.current
    loading.current = true
    setIsLoading(true)
    try {
      const limit = Math.min(
        Math.max(loaded.current, RECYCLE_PAGE_SIZE),
        RECYCLE_MAX_PAGE_SIZE
      )
      const page = await fetchPage(0, limit)
      if (run !== generation.current) return
      loaded.current = page.items.length
      setItems(page.items)
      setTotal(page.total)
      setError(undefined)
    } catch (error) {
      if (run === generation.current) setError(errorMessage(error))
    } finally {
      if (run === generation.current) {
        loading.current = false
        setIsLoading(false)
      }
    }
  }, [fetchPage])

  const loadMore = useCallback(async () => {
    if (loading.current || (total !== undefined && loaded.current >= total))
      return
    const run = generation.current
    loading.current = true
    setIsLoading(true)
    try {
      const page = await fetchPage(loaded.current, RECYCLE_PAGE_SIZE)
      if (run !== generation.current) return
      setItems(previous => {
        const keys = new Set(previous.map(recycleKey))
        const next = [
          ...previous,
          ...page.items.filter(item => !keys.has(recycleKey(item))),
        ]
        loaded.current = next.length
        return next
      })
      setTotal(page.total)
      setError(undefined)
    } catch (error) {
      if (run === generation.current) setError(errorMessage(error))
    } finally {
      if (run === generation.current) {
        loading.current = false
        setIsLoading(false)
      }
    }
  }, [fetchPage, total])

  const openDetails = useCallback(
    (item: RecycleItem) => {
      selected.current = item
      setDetails({ item })
      void loadDetails(item)
    },
    [loadDetails]
  )

  const closeDetails = useCallback(() => {
    selected.current = undefined
    setDetails(undefined)
  }, [])

  const mutate = useCallback(
    async (item: RecycleItem, action: RecycleRequest['action']) => {
      const key = recycleKey(item)
      mutations.current += 1
      setPending(previous => [...previous, key])
      try {
        const response = await socket.emitWithAck('mutate_recycle_bin', {
          table: item.table,
          id: item.id,
          action,
        })
        if (!response.success) throw new Error(response.message)
        if (selected.current && recycleKey(selected.current) === key)
          closeDetails()
        toast.success(
          action === 'restore'
            ? loc.no.admin.recycleBin.restored
            : loc.no.admin.recycleBin.removed
        )
      } catch (error) {
        toast.error(errorMessage(error))
      } finally {
        mutations.current -= 1
        setPending(previous => previous.filter(entry => entry !== key))
      }
    },
    [socket, closeDetails]
  )

  useEffect(() => {
    void Promise.resolve().then(reload)
    const onChange = () => {
      if (mutations.current === 0) toast.info(loc.no.admin.recycleBin.updated)
      void reload()
      if (selected.current) void loadDetails(selected.current)
    }
    socket.on('recycle_bin_changed', onChange)
    socket.on('connect', reload)
    return () => {
      socket.off('recycle_bin_changed', onChange)
      socket.off('connect', reload)
    }
  }, [socket, reload, loadDetails])

  return {
    items,
    total,
    error,
    isLoading,
    hasMore: total === undefined || items.length < total,
    details,
    loadMore,
    reload,
    openDetails,
    closeDetails,
    isPending: (item: RecycleItem) => pending.includes(recycleKey(item)),
    restore: (item: RecycleItem) => mutate(item, 'restore'),
    remove: (item: RecycleItem) => mutate(item, 'delete'),
  }
}
