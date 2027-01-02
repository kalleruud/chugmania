import { cn } from 'cn'
import { Spinner } from './ui/spinner'

export default function PageSpinner({
  compact,
}: Readonly<{ compact?: boolean }>) {
  return (
    <div
      className={cn(
        'flex w-full items-center-safe justify-center-safe',
        compact ? 'h-dvh-safe' : 'h-dvh'
      )}>
      <Spinner className={compact ? undefined : 'size-6'} />
    </div>
  )
}
