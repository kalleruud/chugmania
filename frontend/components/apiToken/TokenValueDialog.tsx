import loc from '@common/locale/locales'
import { Copy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '../ui/alert'
import { Button } from '../ui/button'
import { Dialog, DialogCancel, DialogContent, DialogFooter } from '../ui/dialog'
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
      <DialogContent
        heading={labels.valueTitle}
        description={labels.valueDescription}>
        <Alert variant='destructive'>
          <TriangleAlert />
          <AlertDescription>{labels.valueWarning}</AlertDescription>
        </Alert>

        <label className='grid gap-2 text-sm'>
          {kind === 'calendar' ? 'Lenke' : 'Nøkkel'}
          <Input
            readOnly
            value={value ?? ''}
            className='font-mono text-sm'
            onFocus={e => e.currentTarget.select()}
          />
        </label>
        <DialogFooter>
          <DialogCancel>{loc.no.apiTokens.close}</DialogCancel>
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
