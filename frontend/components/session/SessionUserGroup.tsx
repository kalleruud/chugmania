import NoItems from '@/components/NoItems'
import { PageSubheader } from '@/components/PageHeader'
import UserRow from '@/components/user/UserRow'
import type { UserInfo } from '@common/models/user'
import type { ReactNode } from 'react'

type SessionUserGroupItem = {
  key: string
  user: UserInfo
  highlight?: boolean
  actions?: ReactNode
}

export default function SessionUserGroup({
  title,
  items,
  stickyTitle = false,
  session,
}: Readonly<{
  title: string
  items: SessionUserGroupItem[]
  stickyTitle?: boolean
  session?: string
}>) {
  return (
    <div className='flex min-w-0 flex-col'>
      <PageSubheader
        title={title}
        description={items.length.toString()}
        className={
          stickyTitle
            ? 'sticky -top-2 z-20 -mt-2 bg-background pt-4'
            : undefined
        }
      />
      {items.length === 0 ? (
        <NoItems />
      ) : (
        <div className='desktop:columns-2 desktop:gap-4'>
          {items.map(({ key, user, highlight, actions }) => (
            <UserRow
              key={key}
              item={user}
              session={session}
              className='min-h-14 w-full break-inside-avoid gap-1 rounded-none border-b bg-card px-2 py-1 desktop:px-4'
              highlight={highlight}
              hideRanking>
              {actions}
            </UserRow>
          ))}
        </div>
      )}
    </div>
  )
}
