import loc from '@common/locale/locales'
import { cn } from 'cn'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'

type ConfirmationButtonProps = Parameters<typeof Button>[0] & {
  confirmText?: string
  confirmDuration?: number
}

export default function ConfirmationButton({
  confirmText = loc.no.common.confirm,
  confirmDuration = 3000,
  children,
  className,
  size,
  form,
  onClick,
  ...props
}: Readonly<ConfirmationButtonProps>) {
  const [isConfirming, setIsConfirming] = useState(false)
  const [width, setWidth] = useState<number>()
  useEffect(() => {
    if (!isConfirming) return
    const timer = setTimeout(() => setIsConfirming(false), confirmDuration)
    return () => clearTimeout(timer)
  }, [isConfirming, confirmDuration])

  const icon = size?.startsWith('icon')
  return (
    <Button
      {...props}
      size={size}
      type={isConfirming ? (props.type ?? 'button') : 'button'}
      aria-label={isConfirming ? confirmText : props['aria-label']}
      className={cn(
        icon && 'w-auto gap-0',
        icon && (size === 'icon-sm' ? 'px-2' : 'px-2.5'),
        className
      )}
      style={
        isConfirming && !icon
          ? { ...props.style, minWidth: width }
          : props.style
      }
      onClick={e => {
        if (!isConfirming) {
          if (!icon) setWidth(e.currentTarget.offsetWidth)
          setIsConfirming(true)
          return
        }
        if (form)
          (
            document.getElementById(form) as HTMLFormElement | null
          )?.requestSubmit()
        onClick?.(e)
        setIsConfirming(false)
      }}>
      {isConfirming && !icon ? confirmText : children}
      {icon && (
        <span
          aria-hidden
          className={cn(
            'grid transition-[grid-template-columns] ease-out',
            isConfirming ? 'grid-cols-[1fr]' : 'grid-cols-[0fr]'
          )}>
          <span className='overflow-hidden'>
            <span className='pl-2'>{confirmText}</span>
          </span>
        </span>
      )}
    </Button>
  )
}
