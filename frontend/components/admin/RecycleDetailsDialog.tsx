import { AppDialogContent } from '@/components/AppDialog'
import ObjectViewer from '@/components/object-viewer/ObjectViewer'
import RelativeDate from '@/components/RelativeDate'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import type { RecycleDetails } from '@/hooks/useRecycleBin'
import loc from '@common/locale/locales'
import { RotateCcw, Trash2 } from 'lucide-react'
import RecycleDeleteButton from './RecycleDeleteButton'
import RecycleIcon from './RecycleIcon'
import { recycleIcons } from './recycleIcons'

type RecycleDetailsDialogProps = {
  details: RecycleDetails | undefined
  pending: boolean
  onClose: () => void
  onRestore: () => void
  onRemove: () => void
}

function DetailsBody({ details }: Readonly<{ details: RecycleDetails }>) {
  if (details.error)
    return (
      <Alert variant='destructive'>
        <AlertDescription>{details.error}</AlertDescription>
      </Alert>
    )
  if (!details.record)
    return (
      <div className='flex justify-center p-10'>
        <Spinner />
      </div>
    )
  return (
    <div className='p-4 sm:p-6'>
      <ObjectViewer value={details.record} links={details.links} />
    </div>
  )
}

export default function RecycleDetailsDialog({
  details,
  pending,
  onClose,
  onRestore,
  onRemove,
}: Readonly<RecycleDetailsDialogProps>) {
  return (
    <Dialog open={!!details} onOpenChange={open => !open && onClose()}>
      {details && (
        <AppDialogContent className='flex max-h-[85dvh] flex-col gap-0 overflow-hidden p-0 md:max-w-xl md:p-0'>
          <DialogHeader className='flex-row items-center gap-3 border-b p-4 pr-12 text-left sm:p-6 sm:pr-12'>
            <RecycleIcon table={details.item.table} className='size-10' />
            <div className='flex min-w-0 flex-col gap-1'>
              <DialogTitle className='wrap-anywhere'>
                {details.item.title}
              </DialogTitle>
              <DialogDescription className='flex flex-wrap items-center gap-x-2 text-xs'>
                <span className='font-code'>
                  {recycleIcons[details.item.table].label}
                </span>
                <span aria-hidden>·</span>
                <span>
                  {loc.no.admin.recycleBin.deleted}{' '}
                  <RelativeDate date={details.item.deletedAt} />
                </span>
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className='min-h-0 flex-1 overflow-y-auto'>
            <DetailsBody details={details} />
          </div>
          <DialogFooter className='border-t p-4 sm:px-6'>
            <RecycleDeleteButton item={details.item} onConfirm={onRemove}>
              <Button variant='destructive' disabled={pending}>
                <Trash2 data-icon='inline-start' />
                {loc.no.admin.recycleBin.delete}
              </Button>
            </RecycleDeleteButton>
            <Button disabled={pending} onClick={onRestore}>
              <RotateCcw data-icon='inline-start' />
              {loc.no.admin.recycleBin.restore}
            </Button>
          </DialogFooter>
        </AppDialogContent>
      )}
    </Dialog>
  )
}
