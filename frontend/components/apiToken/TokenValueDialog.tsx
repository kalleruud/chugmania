import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import { Field, FieldLabel } from '@/components/ui/field'
import loc from '@common/locale/locales'
import { Copy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '../ui/alert'
import { Button } from '../ui/button'
import { Dialog, DialogFooter } from '../ui/dialog'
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
      <AppDialogContent
        heading={labels.valueTitle}
        description={labels.valueDescription}>
        <Alert variant='destructive'>
          <TriangleAlert />
          <AlertDescription>{labels.valueWarning}</AlertDescription>
        </Alert>

        <Field className='gap-2'>
          <FieldLabel htmlFor='token-value'>
            {kind === 'calendar' ? 'Lenke' : 'Nøkkel'}
          </FieldLabel>
          <Input
            id='token-value'
            readOnly
            value={value ?? ''}
            className='font-mono text-sm'
            onFocus={e => e.currentTarget.select()}
          />
        </Field>
        <DialogFooter>
          <DialogCancel>{loc.no.apiTokens.close}</DialogCancel>
          <Button
            onClick={async () => {
              if (!value) return
              if (!(await copyToClipboard(value, labels.copied)))
                toast.error(labels.copyFailed)
            }}>
            <Copy data-icon='inline-start' />
            {loc.no.apiTokens.copy}
          </Button>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
