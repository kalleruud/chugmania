import loc from '@common/locale/locales'
import { twMerge } from 'tailwind-merge'

export default function MatchOdds({
  odds,
  className,
}: Readonly<{ odds: number | undefined; className?: string }>) {
  return (
    <div
      className={twMerge(
        'font-kh-interface text-xs text-muted-foreground tabular-nums',
        className
      )}>
      <span className='mr-1 opacity-60'>{loc.no.match.odds}</span>
      {odds?.toFixed(2) ?? loc.no.match.unknownUser}
    </div>
  )
}
