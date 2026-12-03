import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button'
import loc from '@common/locale/locales'
import type { RecycleItem } from '@common/models/recycleBin'
import type { ReactNode } from 'react'

export default function RecycleDeleteButton({
  item,
  onConfirm,
  children,
}: Readonly<{
  item: RecycleItem
  onConfirm: () => void
  children: ReactNode
}>) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {loc.no.admin.recycleBin.deleteTitle}
          </AlertDialogTitle>
          <AlertDialogDescription className='[overflow-wrap:anywhere]'>
            {loc.no.admin.recycleBin.deleteDescription(item.title)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            {loc.no.admin.recycleBin.cancel}
          </AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: 'destructive' })}
            onClick={onConfirm}>
            {loc.no.admin.recycleBin.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
