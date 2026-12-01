import { PageSubheader } from '@/components/PageHeader'
import { Empty } from '@/components/ui/empty'
import UserRow from '@/components/user/UserRow'
import loc from '@common/locale/locales'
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
}: Readonly<{
  title: string
  items: SessionUserGroupItem[]
  stickyTitle?: boolean
}>) {
  return (
    <div className='flex flex-col'>
      <PageSubheader
        title={title}
        description={items.length.toString()}
        className={
          stickyTitle
            ? 'sticky top-0 z-20 bg-background shadow-[0_-0.5rem_0_var(--background)]'
            : undefined
        }
      />
      {items.length === 0 ? (
        <Empty className='border border-input text-sm text-muted-foreground'>
          {loc.no.common.noItems}
        </Empty>
      ) : (
        <div className='rounded-sm bg-background-secondary'>
          {items.map(({ key, user, highlight, actions }) => (
            <UserRow
              key={key}
              item={user}
              className='min-h-12 w-full py-1'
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
