import type { RecycleTable } from '@common/models/recycleBin'
import { twMerge } from 'tailwind-merge'
import { recycleIcons } from './recycleIcons'

export default function RecycleIcon({
  table,
  className,
}: Readonly<{ table: RecycleTable; className?: string }>) {
  const { Icon } = recycleIcons[table]
  return (
    <span
      className={twMerge(
        'flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background-secondary text-muted-foreground',
        className
      )}>
      <Icon className='size-4' />
    </span>
  )
}
