import { Item } from '@/components/ui/item'
import { useRelativeTime } from '@/hooks/useRelativeTime'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import { getSessionDate, isOngoing } from '@common/utils/date'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import type { BaseRowProps } from '../row/RowProps'

export type SessionComponentProps = BaseRowProps<SessionWithSignups>

export function SessionRow({
  item: session,
  className,
}: Readonly<SessionComponentProps>) {
  const distance = useRelativeTime({ date: getSessionDate(session) })
  return (
    <Item
      asChild
      variant='outline'
      className={twMerge('session-row', className)}>
      <Link to={'/sessions/' + session.id}>
        <span className='grid min-w-0 flex-1 text-left'>
          <span className='text-sm text-muted-foreground'>
            {session.date ? distance : loc.no.session.datePoll.pendingDate}
          </span>
          <span
            className={twMerge(
              'truncate',
              session.status === 'cancelled' &&
                'text-muted-foreground line-through'
            )}>
            {session.name}
          </span>
        </span>
        {isOngoing(session) && <span className='live-dot' />}
        <ArrowRight className='size-4 text-muted-foreground' />
      </Link>
    </Item>
  )
}
