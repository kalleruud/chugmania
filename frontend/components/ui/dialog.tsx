'use client'

import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'
import * as React from 'react'

import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import { Button } from './button'

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot='dialog' {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot='dialog-trigger' {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot='dialog-portal' {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot='dialog-close' {...props} />
}

function DialogCancel({
  children = loc.no.common.cancel,
  variant = 'outline',
  disabled,
}: Pick<
  React.ComponentProps<typeof Button>,
  'children' | 'variant' | 'disabled'
>) {
  return (
    <DialogClose asChild>
      <Button type='button' variant={variant} disabled={disabled}>
        {children}
      </Button>
    </DialogClose>
  )
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot='dialog-overlay'
      className={cn(
        'fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0',
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  heading,
  description,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  heading?: string
  description?: string
  showCloseButton?: boolean
}) {
  const focus = React.useRef<HTMLElement | null>(null)
  return (
    <DialogPortal data-slot='dialog-portal'>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot='dialog-content'
        onOpenAutoFocus={() => {
          const active = document.activeElement
          focus.current = active instanceof HTMLElement ? active : null
        }}
        onCloseAutoFocus={event => {
          if (focus.current?.isConnected && focus.current !== document.body) {
            event.preventDefault()
            focus.current.focus({ preventScroll: true })
          }
        }}
        className={cn(
          'fixed bottom-0 left-1/2 z-50 flex max-h-dvh w-full -translate-x-1/2 flex-col gap-4 rounded-t-sm border bg-background p-4 pb-safe-or-4 shadow-lg md:top-1/2 md:bottom-auto md:max-h-[calc(100dvh-2rem)] md:max-w-lg md:-translate-y-1/2 md:rounded-sm md:p-6',
          className
        )}
        {...props}>
        {heading && (
          <DialogHeader>
            <DialogTitle>{heading}</DialogTitle>
            {description && (
              <DialogDescription>{description}</DialogDescription>
            )}
          </DialogHeader>
        )}
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot='dialog-close'
            className="absolute top-2 right-2 z-10 grid size-11 place-items-center rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4">
            <XIcon />
            <span className='sr-only'>Lukk</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='dialog-header'
      className={cn(
        'sticky top-0 z-1 flex shrink-0 flex-col gap-4 bg-background pr-10 [&>[data-slot=dialog-title]]:-mr-10 [&>[data-slot=dialog-title]]:border-b [&>[data-slot=dialog-title]]:pr-10 [&>[data-slot=dialog-title]]:pb-4',
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='dialog-footer'
      className={cn(
        'sticky bottom-0 z-1 flex shrink-0 flex-wrap justify-end gap-2 border-t bg-background pt-4',
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot='dialog-title'
      className={cn(
        'font-f1 text-xl leading-tight font-bold uppercase md:text-2xl',
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot='dialog-description'
      className={cn('text-base text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogCancel,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
