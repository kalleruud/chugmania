import loc from '@common/locale/locales'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { Button } from './ui/button'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { SheetContent } from './ui/sheet'

const phone = matchMedia('(width < 48rem)')

function BottomSheet(props: ComponentProps<typeof DialogContent>) {
  return <SheetContent side='bottom' {...props} />
}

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
  const content = useRef<HTMLDivElement>(null)
  const [mobile, setMobile] = useState(phone.matches)

  useEffect(() => {
    function syncLayout() {
      if (!content.current) setMobile(phone.matches)
    }
    phone.addEventListener('change', syncLayout)
    return () => phone.removeEventListener('change', syncLayout)
  }, [])

  const Content = mobile ? BottomSheet : DialogContent
  return (
    <Content
      ref={content}
      className={cn(
        'flex max-h-dvh flex-col overflow-y-auto p-4 md:p-6',
        mobile && 'mx-auto w-full rounded-t-lg md:max-w-lg',
        className
      )}
      showCloseButton={false}
      onOpenAutoFocus={() => {
        const active = document.activeElement
        previous.current = active instanceof HTMLElement ? active : null
      }}
      onCloseAutoFocus={event => {
        setMobile(phone.matches)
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
    </Content>
  )
}
