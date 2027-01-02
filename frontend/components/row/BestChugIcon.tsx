import loc from '@common/locale/locales'
import type { BestKind } from '@common/utils/bests'
import { Beer } from 'lucide-react'
import { twMerge } from 'tailwind-merge'

const chugClassNames: Record<BestKind, string> = {
  global: 'text-global-best motion-safe:animate-pulse',
  personal: 'text-personal-best',
}

export function BestChugIcon({
  kind,
  className,
}: Readonly<{ kind: BestKind | undefined; className?: string }>) {
  if (!kind) return null
  return (
    <span
      title={loc.no.chugs.best[kind]}
      aria-label={loc.no.chugs.best[kind]}
      className={twMerge(
        'flex size-6 flex-none items-center justify-center',
        chugClassNames[kind],
        className
      )}>
      <Beer className='size-4' />
    </span>
  )
}
