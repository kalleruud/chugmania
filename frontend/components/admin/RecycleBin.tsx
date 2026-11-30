import { groupItems, type Group } from '@/components/grouped-list/grouping'
import { byDay } from '@/components/grouped-list/groupings/date'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { recycleKey, useRecycleBin } from '@/hooks/useRecycleBin'
import loc from '@common/locale/locales'
import type { RecycleItem } from '@common/models/recycleBin'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Trash2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import RecycleDetailsDialog from './RecycleDetailsDialog'
import RecycleRow from './RecycleRow'

const grouping = {
  ...byDay<RecycleItem>(item => item.deletedAt),
  description: () => undefined,
}

const HEADER_HEIGHT = 40
const ROW_HEIGHT = 60

type Row =
  | { kind: 'group'; key: string; group: Group<RecycleItem> }
  | { kind: 'item'; key: string; item: RecycleItem; label: string }

function toRows(items: RecycleItem[]): Row[] {
  return groupItems(items, grouping).flatMap(group => [
    { kind: 'group', key: `group:${group.key}`, group },
    ...group.items.map((item): Row => ({
      kind: 'item',
      key: recycleKey(item),
      item,
      label: group.label,
    })),
  ])
}

function rowLabel(row: Row | undefined) {
  if (!row) return undefined
  return row.kind === 'group' ? row.group.label : row.label
}

function GroupHeader({ label }: Readonly<{ label: string }>) {
  return (
    <div className='flex h-10 items-end bg-card px-4 pb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase'>
      {label}
    </div>
  )
}

export default function RecycleBin() {
  const bin = useRecycleBin()
  const { items, total, error, isLoading, hasMore, loadMore } = bin
  const scrollRef = useRef<HTMLDivElement>(null)
  const rows = toRows(items)

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: index =>
      rows[index].kind === 'group' ? HEADER_HEIGHT : ROW_HEIGHT,
    getItemKey: index => rows[index].key,
    overscan: 10,
  })
  const virtualRows = virtualizer.getVirtualItems()
  const lastIndex = virtualRows.at(-1)?.index ?? -1
  const stickyLabel = rowLabel(rows[virtualizer.range?.startIndex ?? 0])

  useEffect(() => {
    if (hasMore && rows.length > 0 && lastIndex >= rows.length - 10)
      void loadMore()
  }, [hasMore, lastIndex, rows.length, loadMore])

  const isEmpty = total === 0
  const isInitial = total === undefined

  return (
    <Card className='gap-0 overflow-hidden py-0'>
      <header className='flex items-center gap-3 border-b px-4 py-3'>
        <span className='flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary'>
          <Trash2 className='size-4' />
        </span>
        <div className='flex min-w-0 flex-col'>
          <span className='text-sm font-semibold'>
            {loc.no.admin.recycleBin.title}
          </span>
          <p className='text-xs text-muted-foreground tabular-nums'>
            {total === undefined ? '…' : loc.no.admin.recycleBin.count(total)}
          </p>
        </div>
        {isLoading && !isInitial && <Spinner className='ml-auto' />}
      </header>

      {error && (
        <div
          role='alert'
          className='flex items-center justify-between gap-3 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive'>
          <span className='min-w-0'>{error}</span>
          <Button size='sm' variant='outline' onClick={() => void bin.reload()}>
            {loc.no.admin.recycleBin.retry}
          </Button>
        </div>
      )}

      {isInitial && !error && (
        <div className='flex h-64 items-center justify-center'>
          <Spinner />
        </div>
      )}

      {isEmpty && (
        <Empty className='h-64'>
          <EmptyHeader>
            <EmptyMedia variant='icon'>
              <Trash2 />
            </EmptyMedia>
            <EmptyTitle>{loc.no.admin.recycleBin.empty}</EmptyTitle>
            <EmptyDescription>
              {loc.no.admin.recycleBin.emptyDescription}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {rows.length > 0 && (
        <div
          ref={scrollRef}
          className='h-[min(70dvh,40rem)] overflow-y-auto overscroll-contain'>
          {stickyLabel && (
            <div className='pointer-events-none sticky top-0 z-10 h-0'>
              <div className='bg-card px-2'>
                <GroupHeader label={stickyLabel} />
              </div>
            </div>
          )}
          <div
            className='relative w-full'
            style={{ height: virtualizer.getTotalSize() }}>
            {virtualRows.map(virtualRow => {
              const row = rows[virtualRow.index]
              return (
                <div
                  key={virtualRow.key}
                  className='absolute top-0 left-0 w-full px-2'
                  style={{
                    height: virtualRow.size,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}>
                  {row.kind === 'group' ? (
                    <GroupHeader label={row.group.label} />
                  ) : (
                    <RecycleRow
                      item={row.item}
                      pending={bin.isPending(row.item)}
                      onOpen={() => bin.openDetails(row.item)}
                      onRestore={() => void bin.restore(row.item)}
                      onRemove={() => void bin.remove(row.item)}
                    />
                  )}
                </div>
              )
            })}
          </div>
          {hasMore && (
            <div className='flex h-12 items-center justify-center'>
              <Spinner />
            </div>
          )}
        </div>
      )}

      <RecycleDetailsDialog
        details={bin.details}
        pending={!!bin.details && bin.isPending(bin.details.item)}
        onClose={bin.closeDetails}
        onRestore={() => bin.details && void bin.restore(bin.details.item)}
        onRemove={() => bin.details && void bin.remove(bin.details.item)}
      />
    </Card>
  )
}
