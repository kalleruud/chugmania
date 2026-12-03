import { groupItems, type Group } from '@/components/grouped-list/grouping'
import { byDay } from '@/components/grouped-list/groupings/date'
import { PageSubheader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { recycleKey, useRecycleBin } from '@/hooks/useRecycleBin'
import loc from '@common/locale/locales'
import type { RecycleItem } from '@common/models/recycleBin'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import RecycleDetailsDialog from './RecycleDetailsDialog'
import RecycleRow from './RecycleRow'

const grouping = {
  ...byDay<RecycleItem>(item => item.deletedAt),
  description: () => undefined,
}

const HEADER_HEIGHT = 48
const ROW_HEIGHT = 64

type Row =
  | { kind: 'group'; key: string; group: Group<RecycleItem> }
  | {
      kind: 'item'
      key: string
      item: RecycleItem
      group: Group<RecycleItem>
      first: boolean
      last: boolean
    }

function toRows(items: RecycleItem[]): Row[] {
  return groupItems(items, grouping).flatMap(group => [
    { kind: 'group', key: `group:${group.key}`, group },
    ...group.items.map((item, index): Row => ({
      kind: 'item',
      key: recycleKey(item),
      item,
      group,
      first: index === 0,
      last: index === group.items.length - 1,
    })),
  ])
}

function GroupHeader({ group }: Readonly<{ group: Group<RecycleItem> }>) {
  return (
    <PageSubheader
      className='bg-background'
      title={group.label}
      description={group.items.length.toString()}
    />
  )
}

export default function RecycleBin() {
  const bin = useRecycleBin()
  const { items, total, error, hasMore, loadMore } = bin
  const listRef = useRef<HTMLDivElement>(null)
  const [scrollMargin, setScrollMargin] = useState(0)
  const rows = toRows(items)

  useLayoutEffect(() => {
    const element = listRef.current
    if (element)
      setScrollMargin(element.getBoundingClientRect().top + window.scrollY)
  })

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: index =>
      rows[index].kind === 'group' ? HEADER_HEIGHT : ROW_HEIGHT,
    getItemKey: index => rows[index].key,
    overscan: 10,
    scrollMargin,
  })
  const virtualRows = virtualizer.getVirtualItems()
  const lastIndex = virtualRows.at(-1)?.index ?? -1
  const firstRow = rows[virtualizer.range?.startIndex ?? 0]

  useEffect(() => {
    if (rows.length > 0 && lastIndex >= rows.length - 10) loadMore()
  }, [lastIndex, rows.length, loadMore])

  return (
    <div className='flex flex-col gap-2 rounded-sm border bg-background p-2 pt-4'>
      <PageSubheader
        title={loc.no.admin.recycleBin.title}
        description={total?.toString()}
      />

      {error && (
        <div
          role='alert'
          className='flex items-center justify-between gap-3 rounded-sm border border-destructive/40 bg-destructive/10 px-4 py-2 text-sm text-destructive'>
          <span className='min-w-0'>{error}</span>
          <Button size='sm' variant='outline' onClick={() => void bin.reload()}>
            {loc.no.admin.recycleBin.retry}
          </Button>
        </div>
      )}

      {total === undefined && !error && (
        <div className='flex h-32 items-center justify-center'>
          <Spinner />
        </div>
      )}

      {total === 0 && (
        <Empty className='border border-input text-sm text-muted-foreground'>
          {loc.no.admin.recycleBin.empty}
        </Empty>
      )}

      {rows.length > 0 && (
        <div ref={listRef}>
          {(virtualizer.scrollOffset ?? 0) > scrollMargin && (
            <div className='pointer-events-none sticky top-0 z-10 h-0'>
              <GroupHeader group={firstRow.group} />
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
                  className='absolute top-0 left-0 w-full'
                  style={{
                    height: virtualRow.size,
                    transform: `translateY(${virtualRow.start - scrollMargin}px)`,
                  }}>
                  {row.kind === 'group' ? (
                    <div className='flex h-full flex-col justify-end pb-2'>
                      <GroupHeader group={row.group} />
                    </div>
                  ) : (
                    <RecycleRow
                      className={twMerge(
                        'bg-background-secondary',
                        row.first && 'rounded-t-sm',
                        row.last && 'rounded-b-sm'
                      )}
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
    </div>
  )
}
