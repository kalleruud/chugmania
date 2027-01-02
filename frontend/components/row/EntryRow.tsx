import { Button } from '@/components/ui/button'
import { Item } from '@/components/ui/item'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import type { BaseRowProps } from './RowProps'

export type EntryRowProps<T> = Omit<BaseRowProps<T>, 'onClick'> & {
  onClick?: () => void
}

export default function EntryRow({
  label,
  onClick,
  className,
  children,
  ...props
}: Readonly<
  Omit<ComponentProps<'div'>, 'onClick'> & {
    label: string
    onClick?: () => void
  }
>) {
  return (
    <Item
      {...props}
      className={twMerge(
        'relative flex-nowrap items-stretch border-0 p-0 text-base [&_a]:relative [&_button:not(.absolute)]:relative',
        className
      )}>
      {onClick && (
        <Button
          variant='ghost'
          data-action='entry-action'
          type='button'
          className='absolute inset-0 rounded-[inherit]'
          aria-label={'Åpne ' + label}
          onClick={onClick}
        />
      )}
      {children}
    </Item>
  )
}
