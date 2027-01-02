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
    <div
      {...props}
      className={twMerge(
        'relative [&_a]:relative [&_button:not(.absolute)]:relative',
        className
      )}>
      {onClick && (
        <button
          type='button'
          className='absolute inset-0 rounded-[inherit]'
          aria-label={'Åpne ' + label}
          onClick={onClick}
        />
      )}
      {children}
    </div>
  )
}
