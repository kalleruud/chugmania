import loc from '@common/locale/locales'
import { Dices } from 'lucide-react'
import { twMerge } from 'tailwind-merge'

export default function MatchOdds({
  odds,
  className,
}: Readonly<{ odds: number | undefined; className?: string }>) {
  return (
    <div
      title={loc.no.match.odds}
      className={twMerge(
        'font-kh-interface text-xs text-muted-foreground tabular-nums',
        className
      )}>
      <Dices
        aria-label={loc.no.match.odds}
        className='mr-1 inline size-[1em] align-[-0.125em] opacity-60'
      />
      {odds?.toFixed(2) ?? loc.no.match.unknownUser}
    </div>
  )
}
