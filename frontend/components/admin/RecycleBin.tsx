import { byDay } from '@/components/grouped-list/groupings/date'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty } from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { recycleKey, useRecycleBin } from '@/hooks/useRecycleBin'
import loc from '@common/locale/locales'
import type { RecycleItem } from '@common/models/recycleBin'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import GroupedList from '../grouped-list/GroupedList'
import RecycleDetailsDialog from './RecycleDetailsDialog'
import RecycleRow from './RecycleRow'

const grouping = {
  ...byDay<RecycleItem>(item => item.deletedAt),
  description: () => undefined,
}

const pageSize = 8
export default function RecycleBin() {
  const bin = useRecycleBin()
  const { items, total, error, hasMore, loadMore } = bin
  const [limit, setLimit] = useState(pageSize)
  function showMore() {
    if (limit + pageSize > items.length && hasMore) loadMore()
    setLimit(limit + pageSize)
  }
  return (
    <div className='grid grid-cols-1 gap-4'>
      <div className='toolbar'>
        <h2>{loc.no.admin.recycleBin.title}</h2>
        <span className='metric text-muted-foreground'>{total}</span>
      </div>
      {error && (
        <Alert
          variant='destructive'
          className='flex items-center justify-between gap-3'>
          <AlertDescription>{error}</AlertDescription>
          <Button size='sm' variant='outline' onClick={() => void bin.reload()}>
            {loc.no.admin.recycleBin.retry}
          </Button>
        </Alert>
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

      {items.length > 0 && (
        <GroupedList
          items={items.slice(0, limit)}
          grouping={grouping}
          getKey={recycleKey}
          Row={RecycleRow}
          itemsClassName='panel gap-0 divide-y [&>*]:h-16'
          rowProps={item => ({
            item,
            pending: bin.isPending(item),
            onOpen: () => bin.openDetails(item),
            onRestore: () => void bin.restore(item),
            onRemove: () => void bin.remove(item),
          })}
        />
      )}
      {(limit < items.length || hasMore) && total !== undefined && (
        <Button
          className='w-fit text-muted-foreground'
          variant='ghost'
          disabled={bin.isLoading}
          onClick={showMore}>
          <ChevronDown data-icon='inline-start' />
          {loc.no.common.showMore}
        </Button>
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
