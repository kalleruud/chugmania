import NoItems from '@/components/NoItems'
import { ItemGroup } from '@/components/ui/item'
import loc from '@common/locale/locales'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState, type ComponentType } from 'react'
import { twMerge } from 'tailwind-merge'
import { PageSubheader } from '../PageHeader'
import { Button } from '../ui/button'
import { groupItems, limitGroups, type Group, type Grouping } from './grouping'

type GroupedListProps<T, P> = {
  items: T[]
  Row: ComponentType<P>
  rowProps: (item: T) => P
  getKey: (item: T) => string
  grouping?: Grouping<T>
  totalLimit?: number
  paired?: boolean
  splitColumns?: boolean
  itemsClassName?: string
}

const UNGROUPED_KEY = ''

function toGroups<T>(items: T[], grouping?: Grouping<T>): Group<T>[] {
  if (grouping) return groupItems(items, grouping)
  return [{ key: UNGROUPED_KEY, label: '', items }]
}

function LimitButtons({
  onShowMore,
  onShowLess,
}: Readonly<{ onShowMore?: () => void; onShowLess?: () => void }>) {
  if (!onShowMore && !onShowLess) return undefined

  return (
    <div className='flex gap-2'>
      {onShowMore && (
        <Button
          variant='outline'
          size='sm'
          className='w-fit'
          onClick={onShowMore}>
          <ChevronDown data-icon='inline-start' />
          {loc.no.common.showMore}
        </Button>
      )}
      {onShowLess && (
        <Button
          variant='outline'
          size='sm'
          className='w-fit'
          onClick={onShowLess}>
          <ChevronUp data-icon='inline-start' />
          {loc.no.common.showLess}
        </Button>
      )}
    </div>
  )
}

export default function GroupedList<T, P extends object>({
  items,
  Row,
  rowProps,
  getKey,
  grouping,
  totalLimit,
  itemsClassName,
  paired,
  splitColumns,
}: Readonly<GroupedListProps<T, P>>) {
  const [totalCount, setTotalCount] = useState(totalLimit)

  if (items.length === 0) {
    return <NoItems />
  }

  const { visibleGroups, canShowMore } = limitGroups(
    toGroups(items, grouping),
    totalCount
  )
  const canShowLessTotal =
    totalLimit !== undefined &&
    totalCount !== undefined &&
    totalCount > totalLimit

  return (
    <div
      className={paired ? 'pair [&>div]:col-span-full' : 'flex flex-col gap-2'}>
      {visibleGroups.map(({ group, shown }) => (
        <section key={group.key} className='flex min-w-0 flex-col gap-2'>
          {grouping && (
            <PageSubheader
              className='sticky top-0 z-10 bg-background'
              title={group.label}
              icon={group.icon}
              description={group.description}
            />
          )}
          <ItemGroup
            className={twMerge('gap-2', itemsClassName)}
            style={
              splitColumns
                ? { gridTemplateRows: `repeat(${Math.ceil(shown / 2)}, auto)` }
                : undefined
            }>
            {group.items.slice(0, shown).map(item => (
              <div role='listitem' key={getKey(item)} className='grid min-w-0'>
                <Row {...rowProps(item)} />
              </div>
            ))}
          </ItemGroup>
        </section>
      ))}
      {totalLimit !== undefined && (
        <LimitButtons
          onShowMore={
            canShowMore
              ? () => setTotalCount(count => (count ?? 0) + totalLimit)
              : undefined
          }
          onShowLess={
            canShowLessTotal ? () => setTotalCount(totalLimit) : undefined
          }
        />
      )}
    </div>
  )
}
