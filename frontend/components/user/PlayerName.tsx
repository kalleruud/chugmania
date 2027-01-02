import { ItemTitle } from '@/components/ui/item'
import { getUserFullName, type UserInfo } from '@common/models/user'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

type PlayerNameProps = ComponentProps<typeof ItemTitle> & { user: UserInfo }

export default function PlayerName({
  user,
  className,
  children,
  ...props
}: Readonly<PlayerNameProps>) {
  return (
    <ItemTitle
      className={twMerge(
        'block min-w-0 flex-1 font-f1 text-base text-muted-foreground uppercase',
        className
      )}
      title={getUserFullName(user)}
      {...props}>
      {user.lastName && <>{user.firstName} </>}
      <span className='font-bold text-foreground'>
        {user.lastName || user.firstName}
      </span>
      {children}
    </ItemTitle>
  )
}
