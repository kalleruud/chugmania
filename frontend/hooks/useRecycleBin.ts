import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  RECYCLE_PAGE_SIZE,
  type RecycleItem,
  type RecycleRecord,
  type RecycleRequest,
  type RecycleTable,
} from '@common/models/recycleBin'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

const pageRoutes: Partial<Record<RecycleTable, string>> = {
  users: 'users',
  tracks: 'tracks',
  sessions: 'sessions',
}

export function recycleKey(item: Pick<RecycleItem, 'table' | 'id'>) {
  return `${item.table}:${item.id}`
}

function recycleLink(table: RecycleTable, id: unknown) {
  const route = pageRoutes[table]
  return route && typeof id === 'string' ? `/${route}/${id}` : undefined
}

function recordLinks(item: RecycleItem, { record, relations }: RecycleRecord) {
  const links: Record<string, string> = {}
  const own = recycleLink(item.table, item.id)
  if (own) links.id = own
  for (const [field, table] of Object.entries(relations)) {
    const link = recycleLink(table, record[field])
    if (link) links[field] = link
  }
  return links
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
  const [isLoading, setIsLoading] = useState(true)
  const [pending, setPending] = useState<string[]>([])
  const [details, setDetails] = useState<RecycleDetails>()
  const latest = useRef(0)
  const selected = details?.item

  async function load(offset: number) {
    const request = ++latest.current
    setIsLoading(true)
    const response = await socket.emitWithAck('get_recycle_bin', {
      offset,
      limit: RECYCLE_PAGE_SIZE,
    })
    if (request !== latest.current) return
    setIsLoading(false)
    if (!response.success) return setError(response.message)
    const page = response.items.map(item => ({
      ...item,
      deletedAt: new Date(item.deletedAt),
    }))
    setItems(previous => (offset === 0 ? page : [...previous, ...page]))
    setTotal(response.total)
    setError(undefined)
  }

  async function mutate(item: RecycleItem, action: RecycleRequest['action']) {
    const key = recycleKey(item)
    setPending(previous => [...previous, key])
    const response = await socket.emitWithAck('mutate_recycle_bin', {
      table: item.table,
      id: item.id,
      action,
    })
    setPending(previous => previous.filter(entry => entry !== key))
    if (!response.success) return toast.error(response.message)
    setDetails(current =>
      current && recycleKey(current.item) === key ? undefined : current
    )
    toast.success(
      action === 'restore'
        ? loc.no.admin.recycleBin.restored
        : loc.no.admin.recycleBin.removed
    )
    void load(0)
  }

  useEffect(() => {
    const reload = () => void load(0)
    const onChange = () => {
      toast.info(loc.no.admin.recycleBin.updated)
      reload()
    }
    reload()
    socket.on('recycle_bin_changed', onChange)
    socket.on('connect', reload)
    return () => {
      socket.off('recycle_bin_changed', onChange)
      socket.off('connect', reload)
    }
  }, [socket])

  useEffect(() => {
    if (!selected) return
    const fetchRecord = async () => {
      const response = await socket.emitWithAck('get_recycle_record', {
        table: selected.table,
        id: selected.id,
      })
      const next: RecycleDetails = response.success
        ? {
            item: selected,
            record: response.record,
            links: recordLinks(selected, response),
          }
        : { item: selected, error: response.message }
      setDetails(current => (current?.item === selected ? next : current))
    }
    void fetchRecord()
    socket.on('recycle_bin_changed', fetchRecord)
    return () => {
      socket.off('recycle_bin_changed', fetchRecord)
    }
  }, [socket, selected])

  const hasMore = total === undefined || items.length < total

  return {
    items,
    total,
    error,
    isLoading,
    hasMore,
    details,
    reload: () => load(0),
    loadMore: () => {
      if (!isLoading && hasMore) void load(items.length)
    },
    openDetails: (item: RecycleItem) => setDetails({ item }),
    closeDetails: () => setDetails(undefined),
    isPending: (item: RecycleItem) => pending.includes(recycleKey(item)),
    restore: (item: RecycleItem) => mutate(item, 'restore'),
    remove: (item: RecycleItem) => mutate(item, 'delete'),
  }
}
