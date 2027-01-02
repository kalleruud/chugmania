import loc from '@common/locale/locales'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { useRef, type ComponentProps } from 'react'
import { Button } from './ui/button'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

export function DialogCancel({
  children = loc.no.common.cancel,
  variant = 'outline',
  disabled,
}: Pick<ComponentProps<typeof Button>, 'children' | 'variant' | 'disabled'>) {
  return (
    <DialogClose asChild>
      <Button type='button' variant={variant} disabled={disabled}>
        {children}
      </Button>
    </DialogClose>
  )
}

export function AppDialogContent({
  className,
  heading,
  description,
  children,
  showCloseButton = true,
  ...props
}: ComponentProps<typeof DialogContent> & {
  heading?: string
  description?: string
}) {
  const previous = useRef<HTMLElement | null>(null)
  return (
    <DialogContent
      className={cn('flex flex-col overflow-y-auto p-4 md:p-6', className)}
      showCloseButton={false}
      onOpenAutoFocus={() => {
        const active = document.activeElement
        previous.current = active instanceof HTMLElement ? active : null
      }}
      onCloseAutoFocus={event => {
        if (
          previous.current?.isConnected &&
          previous.current !== document.body
        ) {
          event.preventDefault()
          previous.current.focus({ preventScroll: true })
        }
      }}
      {...props}>
      {heading && (
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
      )}
      {children}
      {showCloseButton && (
        <DialogClose asChild>
          <Button
            className='dialog-dismiss'
            type='button'
            variant='ghost'
            size='icon'
            aria-label='Lukk'>
            <XIcon />
          </Button>
        </DialogClose>
      )}
    </DialogContent>
  )
}
