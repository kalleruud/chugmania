import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import loc from '@common/locale/locales'
import { useId, useState, type ComponentType, type ReactNode } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogFooter, DialogTrigger } from './ui/dialog'
type CreateDialogProps = {
  children: ReactNode
  copy: { title: string; description: string }
  submit?: ReactNode
  Form: ComponentType<{
    id: string
    variant: 'create'
    className: string
    onSubmitResponse: (success: boolean) => void
  }>
}
export default function CreateDialog({
  children,
  copy,
  submit,
  Form,
}: Readonly<CreateDialogProps>) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <AppDialogContent heading={copy.title} description={copy.description}>
        <Form
          id={id}
          variant='create'
          className='py-2'
          onSubmitResponse={success => success && setOpen(false)}
        />
        <DialogFooter>
          <DialogCancel />
          <Button type='submit' form={id}>
            {submit ?? loc.no.common.continue}
          </Button>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
