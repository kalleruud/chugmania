import { Item, ItemActions, ItemContent } from '@/components/ui/item'
import { useData } from '@/contexts/DataContext'
import type { UserInfo } from '@common/models/user'
import { ChevronRight, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import type { BaseRowProps } from '../row/RowProps'
import { Spinner } from '../ui/spinner'
import PlayerName from './PlayerName'
import RatingChange from './RatingChange'

type UserRowProps = BaseRowProps<UserInfo> & {
  hideRanking?: boolean
  rank?: number
  trailing?: ReactNode
  session?: string
}

export default function UserRow({
  item: user,
  className,
  hideLink,
  highlight,
  hideRanking,
  children,
  rank,
  trailing,
  session,
  ...props
}: Readonly<UserRowProps>) {
  const { rankings, isLoadingData } = useData()

  if (isLoadingData) {
    return <Spinner className='size-4' />
  }

  const ranking =
    rank === undefined ? rankings.find(r => r.user === user.id)?.ranking : rank

  const showRanking = !hideRanking && ranking
  const showMissingRanking = !hideRanking && !ranking

  const content = (
    <>
      <ItemContent className='relative z-10 min-w-0 flex-row items-center gap-2'>
        {showRanking && (
          <p
            className={twMerge(
              'w-6 flex-none text-center font-kh-interface text-lg font-black text-muted-foreground tabular-nums',
              highlight && 'text-selected-text'
            )}>
            {ranking}
          </p>
        )}

        {showMissingRanking && (
          <Minus className='size-4 flex-none text-muted-foreground' />
        )}

        <PlayerName user={user} className='mr-auto truncate text-start'>
          {session && <RatingChange user={user.id} session={session} />}
        </PlayerName>

        {children && (
          <div className='pointer-events-auto relative z-10 flex-none'>
            {children}
          </div>
        )}

        {trailing && <div className='flex-none'>{trailing}</div>}
      </ItemContent>
      {!hideLink && !(children && hideRanking) && (
        <ItemActions className='relative z-10'>
          <ChevronRight className='size-4' />
        </ItemActions>
      )}
    </>
  )

  if (hideLink) {
    return (
      <Item
        key={user.id}
        className={twMerge('group flex-nowrap', className)}
        asChild
        {...props}>
        <div>{content}</div>
      </Item>
    )
  }

  return (
    <Item
      key={user.id}
      className={twMerge(
        'group relative flex-nowrap duration-150 hover:bg-accent/50',
        className
      )}
      {...props}>
      <div className='pointer-events-none contents'>{content}</div>
      <Link
        className='absolute inset-0 z-0 rounded-sm transition-colors duration-100'
        to={`/users/${user.id}`}
        aria-label={`${user.firstName} ${user.lastName}`}
      />
    </Item>
  )
}
