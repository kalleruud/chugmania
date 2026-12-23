import loc from '@common/locale/locales'
import { Copy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '../ui/alert'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog'
import { Input } from '../ui/input'
import { copyToClipboard } from './apiTokens'

export default function TokenValueDialog({
  kind = 'token',
  value,
  onClose,
}: Readonly<{
  kind?: 'token' | 'calendar'
  value: string | undefined
  onClose: () => void
}>) {
  const labels =
    kind === 'calendar' ? loc.no.session.calendar : loc.no.apiTokens
  return (
    <Dialog
      open={value !== undefined}
      onOpenChange={open => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{labels.valueTitle}</DialogTitle>
          <DialogDescription>{labels.valueDescription}</DialogDescription>
        </DialogHeader>

        <Alert variant='destructive'>
          <TriangleAlert />
          <AlertDescription>{labels.valueWarning}</AlertDescription>
        </Alert>

        <Input
          readOnly
          value={value ?? ''}
          className='font-mono text-xs'
          onFocus={e => e.currentTarget.select()}
        />

        <DialogFooter>
          <DialogClose asChild>
            <Button variant='outline'>{loc.no.apiTokens.close}</Button>
          </DialogClose>
          <Button
            onClick={async () => {
              if (!value) return
              if (!(await copyToClipboard(value, labels.copied)))
                toast.error(labels.copyFailed)
            }}>
            <Copy />
            {loc.no.apiTokens.copy}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
