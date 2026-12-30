import { Button } from '@/components/ui/button'
import { isRecord } from '@common/utils/utils'
import type { ComponentProps, MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

function getOrigin(state: unknown): string | undefined {
  return isRecord(state) && typeof state.from === 'string'
    ? state.from
    : undefined
}

type CloseButtonProps = { fallback: string } & ComponentProps<typeof Button>

export default function CloseButton({
  fallback,
  children,
  ...props
}: Readonly<CloseButtonProps>) {
  const origin = getOrigin(useLocation().state)
  const navigate = useNavigate()

  const goBack = (event: MouseEvent) => {
    const { metaKey, ctrlKey, shiftKey, altKey } = event
    if (!origin || metaKey || ctrlKey || shiftKey || altKey) return
    event.preventDefault()
    void navigate(-1)
  }

  return (
    <Button asChild {...props}>
      <Link to={origin ?? fallback} replace onClick={goBack}>
        {children}
      </Link>
    </Button>
  )
}
