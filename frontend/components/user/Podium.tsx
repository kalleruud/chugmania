import { Item } from '@/components/ui/item'
import { getUserFullName, type UserInfo } from '@common/models/user'
import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import PlayerName from './PlayerName'

export type PodiumEntry = {
  user: UserInfo
  rank: number
  detail?: ReactNode
}

type PodiumProps = {
  entries: PodiumEntry[]
  compact?: boolean
} & ComponentProps<'ol'>

export default function Podium({
  entries,
  compact,
  className,
  ...props
}: Readonly<PodiumProps>) {
  if (!entries.length) return null
  const ranks = [...new Set(entries.map(entry => entry.rank))]
  const separateMedals = ranks.length === 3 && entries.length === 3
  return (
    <ol
      className={twMerge(
        'podium grid grid-cols-2 gap-2 desktop:gap-4',
        !compact && '@container/podium',
        className
      )}
      {...props}>
      {ranks.map(rank => (
        <li
          key={rank}
          value={rank}
          className={twMerge(
            'col-span-full grid auto-cols-[minmax(8.5rem,1fr)] grid-flow-col gap-2 overflow-x-auto desktop:gap-4',
            separateMedals && rank !== 1 && '@3xl/podium:col-span-1'
          )}>
          {entries
            .filter(entry => entry.rank === rank)
            .map(entry => (
              <PodiumPlayer key={entry.user.id} compact={compact} {...entry} />
            ))}
        </li>
      ))}
    </ol>
  )
}

function PodiumPlayer({
  rank,
  user,
  detail,
  compact,
}: Readonly<PodiumEntry & { compact?: boolean }>) {
  const name = getUserFullName(user)
  return (
    <div
      data-rank={rank}
      className='@container rounded-sm border-t-2 border-current bg-current/10 data-[rank=1]:text-gold data-[rank=2]:text-silver data-[rank=3]:text-bronze'>
      <Item
        asChild
        className={twMerge(
          'h-full min-h-[73px] flex-nowrap gap-3 border-0 px-4 py-2 text-base focus-visible:ring-inset @max-2xs:flex-col @max-2xs:gap-1 @max-2xs:px-2 @max-2xs:text-center @3xl/podium:min-h-[89px]',
          rank === 1 &&
            '@3xl/podium:min-h-[113px] @3xl/podium:gap-7 @3xl/podium:px-6'
        )}>
        <Link to={'/users/' + user.id} title={name}>
          <span
            className={twMerge(
              'metric leading-none',
              compact ? 'text-3xl' : 'text-[44px]',
              rank === 1 && '@3xl/podium:text-7xl'
            )}>
            {rank}
          </span>
          <PlayerName
            user={user}
            className={twMerge(
              'leading-tight text-balance wrap-anywhere',
              compact ? 'text-sm' : '@max-2xs:text-sm @sm:text-lg @3xl:text-2xl'
            )}
          />
          <span
            className={twMerge(
              'metric shrink-0 text-right text-foreground',
              compact ? 'text-base [&_.text-sm]:text-xs' : 'text-xl',
              rank === 1 && '@3xl/podium:text-4xl'
            )}>
            {detail}
          </span>
        </Link>
      </Item>
    </div>
  )
}
