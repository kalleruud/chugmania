import { getUserFullName, type UserInfo } from '@common/models/user'
import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

export type PodiumEntry = {
  user: UserInfo
  rank: number
  detail?: ReactNode
}

type PodiumProps = {
  entries: PodiumEntry[]
  compact?: boolean
} & ComponentProps<'ol'>

const medals = ['text-gold', 'text-silver', 'text-bronze']
export default function Podium({
  entries,
  compact,
  className,
  ...props
}: Readonly<PodiumProps>) {
  if (!entries.length) return null
  return (
    <ol
      className={twMerge(
        compact
          ? 'panel divide-y'
          : 'grid gap-2 desktop:grid-cols-2 desktop:gap-4',
        className
      )}
      {...props}>
      {entries.map(({ user, rank, detail }) => (
        <li
          key={user.id}
          className={twMerge(
            'min-w-0',
            !compact && 'rounded-sm border-t-2 bg-current/10',
            !compact && rank === 1 && 'col-span-full',
            medals[rank - 1]
          )}>
          <Link
            to={'/users/' + user.id}
            title={getUserFullName(user)}
            className={twMerge(
              'flex min-h-19 items-center gap-4 px-4 hover:bg-muted',
              !compact && 'desktop:min-h-23 desktop:px-6',
              !compact && rank === 1 && 'desktop:min-h-29'
            )}>
            <span
              className={twMerge(
                'metric text-[44px] leading-none',
                !compact && rank === 1 && 'desktop:text-7xl'
              )}>
              {rank}
            </span>
            <span className='min-w-0 flex-1'>
              <span className='relative -mb-2 block truncate font-northwell text-3xl leading-tight text-selected-text'>
                {user.firstName}
              </span>
              <span className='block truncate font-f1 font-bold text-foreground uppercase'>
                {user.lastName}
              </span>
            </span>
            <span
              className={twMerge(
                'metric shrink-0 text-right text-xl text-foreground',
                !compact && rank === 1 && 'desktop:text-4xl'
              )}>
              {detail}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
