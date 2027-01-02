import { Loader2Icon } from 'lucide-react'

import { cn } from '@/lib/utils'

function Spinner({ className, ...props }: React.ComponentProps<'svg'>) {
  return (
    <Loader2Icon
      aria-label='Loading'
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  )
}

function PageSpinner({ compact }: { compact?: boolean }) {
  return (
    <div className={cn('flex w-full items-center-safe justify-center-safe', compact ? 'h-dvh-safe' : 'h-dvh')}>
      <Spinner className={compact ? undefined : 'size-6'} />
    </div>
  )
}

export { PageSpinner, Spinner }
