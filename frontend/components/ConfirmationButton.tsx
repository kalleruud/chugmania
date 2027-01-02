import loc from '@common/locale/locales'
import { useEffect, useState } from 'react'
import { Button } from './ui/button'

type ConfirmationButtonProps = Parameters<typeof Button>[0] & {
  confirmText?: string
  confirmDuration?: number
}

export default function ConfirmationButton({
  confirmText = loc.no.common.confirm,
  confirmDuration = 8000,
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

  if (isConfirming)
    return (
      <Button
        {...props}
        aria-label={confirmText}
        onClick={e => {
          if (form)
            (
              document.getElementById(form) as HTMLFormElement | undefined
            )?.requestSubmit()
          onClick?.(e)
          setIsConfirming(false)
        }}
        style={{ ...props.style, minWidth: width }}
        variant={'default'}>
        {confirmText}
      </Button>
    )

  return (
    <Button
      {...props}
      type='button'
      onClick={e => {
        setWidth(e.currentTarget.offsetWidth)
        setIsConfirming(true)
      }}
    />
  )
}
