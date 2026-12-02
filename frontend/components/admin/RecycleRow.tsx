import RelativeDate from '@/components/RelativeDate'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import loc from '@common/locale/locales'
import type { RecycleItem } from '@common/models/recycleBin'
import { RotateCcw, Trash2 } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import RecycleDeleteButton from './RecycleDeleteButton'
import RecycleIcon from './RecycleIcon'

type RecycleRowProps = {
  className?: string
  item: RecycleItem
  pending: boolean
  onOpen: () => void
  onRestore: () => void
  onRemove: () => void
}

export default function RecycleRow({
  className,
  item,
  pending,
  onOpen,
  onRestore,
  onRemove,
}: Readonly<RecycleRowProps>) {
  return (
    <div
      className={twMerge(
        'flex h-full items-center gap-1 pr-3 transition-colors hover:bg-foreground/10 has-[button:disabled]:opacity-60',
        className
      )}>
      <button
        type='button'
        onClick={onOpen}
        aria-label={`${loc.no.admin.recycleBin.details}: ${item.title}`}
        className='flex h-full min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-sm pl-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50'>
        <RecycleIcon table={item.table} />
        <span className='flex min-w-0 flex-1 flex-col gap-0.5'>
          <span className='truncate text-sm font-medium'>{item.title}</span>
          <span className='truncate font-code text-xs text-muted-foreground'>
            {item.table}
          </span>
        </span>
      </button>
      <RelativeDate
        date={item.deletedAt}
        className='mr-1 shrink-0 text-xs text-muted-foreground'
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant='ghost'
            size='icon-sm'
            disabled={pending}
            aria-label={loc.no.admin.recycleBin.restore}
            onClick={onRestore}>
            <RotateCcw />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{loc.no.admin.recycleBin.restore}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <RecycleDeleteButton item={item} onConfirm={onRemove}>
          <TooltipTrigger asChild>
            <Button
              variant='destructive'
              size='icon-sm'
              disabled={pending}
              aria-label={loc.no.admin.recycleBin.delete}>
              <Trash2 />
            </Button>
          </TooltipTrigger>
        </RecycleDeleteButton>
        <TooltipContent>{loc.no.admin.recycleBin.delete}</TooltipContent>
      </Tooltip>
    </div>
  )
}
