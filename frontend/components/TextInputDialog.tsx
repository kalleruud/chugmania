import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  useId,
  useState,
  type ComponentProps,
  type ReactElement,
  type SubmitEvent,
} from 'react'
import { toast } from 'sonner'
import { Button } from './ui/button'
import {
  Dialog,
  DialogCancel,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'

export default function TextInputDialog({
  children,
  title,
  description,
  label,
  initial = '',
  submitLabel = loc.no.common.save,
  save,
  timeoutMs = 10_000,
  cancelVariant,
  ...input
}: Readonly<
  {
    children: ReactElement
    title: string
    description: string
    label?: string
    initial?: string
    submitLabel?: string
    timeoutMs?: number
    save: (value: string) => Promise<void>
    cancelVariant?: ComponentProps<typeof DialogCancel>['variant']
  } & Pick<
    ComponentProps<typeof Input>,
    | 'required'
    | 'maxLength'
    | 'placeholder'
    | 'type'
    | 'inputMode'
    | 'aria-label'
  >
>) {
  const { socket, isConnected } = useConnection()
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(initial)
  const [pending, setPending] = useState(false)
  const trimmed = value.trim()
  const disabled =
    !isConnected ||
    pending ||
    trimmed === initial ||
    (input.required && !trimmed)
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    setPending(true)
    try {
      socket.timeout(timeoutMs)
      await save(trimmed)
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={next => {
        if (pending) return
        if (next) setValue(initial)
        setOpen(next)
      }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent heading={title} description={description}>
        <form onSubmit={submit} className='flex flex-col gap-4'>
          {label && <Label htmlFor={inputId}>{label}</Label>}
          <Input
            {...input}
            id={inputId}
            autoFocus
            value={value}
            disabled={pending}
            onChange={event => setValue(event.target.value)}
          />
          <DialogFooter>
            <DialogCancel variant={cancelVariant} disabled={pending} />
            <Button type='submit' disabled={disabled}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
