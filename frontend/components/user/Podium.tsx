import { Item } from '@/components/ui/item'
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

export default function Podium({
  entries,
  compact,
  className,
  ...props
}: Readonly<PodiumProps>) {
  if (!entries.length) return null
  return (
    <ol
      className={twMerge('podium', className)}
      data-compact={compact}
      {...props}>
      {entries.map(({ user, rank, detail }) => (
        <li key={user.id} data-rank={rank}>
          <Item asChild>
            <Link to={'/users/' + user.id} title={getUserFullName(user)}>
              <span className='metric podium-rank'>{rank}</span>
              <span className='min-w-0 flex-1'>
                <span className='podium-first'>{user.firstName}</span>
                <span className='podium-last'>{user.lastName}</span>
              </span>
              <span className='metric podium-detail'>{detail}</span>
            </Link>
          </Item>
        </li>
      ))}
    </ol>
  )
}
