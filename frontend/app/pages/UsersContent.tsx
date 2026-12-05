import { PageHeader } from '@/components/PageHeader'
import { SeeMoreLink } from '@/components/SeeMoreLink'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Empty } from '@/components/ui/empty'
import { Item, ItemContent, ItemMedia } from '@/components/ui/item'
import { Skeleton } from '@/components/ui/skeleton'
import Podium from '@/components/user/Podium'
import UserForm from '@/components/user/UserForm'
import UserRow from '@/components/user/UserRow'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { Ranking } from '@common/models/ranking'
import type { UserInfo } from '@common/models/user'
import { PlusIcon, UsersIcon } from '@heroicons/react/24/solid'
import { Award } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

export type UsersContentProps = {
  limit?: number
  showAll?: boolean
  showLink?: boolean
} & ComponentProps<'div'>

function UserRowList({
  users,
  rankings,
  showPodium,
}: Readonly<{
  users: UserInfo[]
  rankings: Ranking[]
  showPodium?: boolean
}>) {
  if (users.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {loc.no.common.noItems}
      </Empty>
    )
  }

  const podium = users.slice(0, showPodium ? 3 : 0).flatMap((user, index) => {
    const ranking = rankings.find(r => r.user === user.id)
    if (!ranking) return []
    return [
      {
        user,
        rank: index + 1,
        detail: (
          <span className='flex items-center gap-1'>
            <Award className='size-3.5' />
            {ranking.totalRating.toFixed()}
          </span>
        ),
      },
    ]
  })
  const rest = users.slice(podium.length)

  return (
    <div className='flex flex-col gap-4'>
      <Podium entries={podium} />
      {rest.length > 0 && (
        <div className='rounded-sm bg-background-secondary'>
          {rest.map((user, index) => (
            <UserRow
              key={user.id}
              item={user}
              highlight
              rank={
                rankings.some(r => r.user === user.id)
                  ? index + podium.length + 1
                  : undefined
              }
              className='py-3 first:pt-4 last:pb-4'
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function UsersContent({
  className,
  limit,
  showAll,
  showLink,
}: Readonly<UsersContentProps>) {
  const { users: ud, rankings } = useData()
  const { isLoggedIn, loggedInUser, isLoading } = useAuth()
  const isModerator = isLoggedIn && loggedInUser.role !== 'user'

  const [open, setOpen] = useState(false)

  if (ud === undefined) {
    return (
      <div className={twMerge('flex flex-col', className)}>
        <Item>
          <ItemMedia>
            <Skeleton className='size-8 rounded-sm' />
          </ItemMedia>
          <ItemContent>
            <Skeleton className='h-6 w-24 rounded-sm' />
            <Skeleton className='h-4 w-64 rounded-sm' />
          </ItemContent>
        </Item>

        <div className='overflow-clip rounded-sm'>
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
        </div>
      </div>
    )
  }

  const users = ud
    .filter(u => !u.email.endsWith('@chugmania.no') || showAll)
    .toSorted((a, b) => {
      const rankA =
        rankings.find(r => r.user === a.id)?.ranking ?? Number.MAX_SAFE_INTEGER
      const rankB =
        rankings.find(r => r.user === b.id)?.ranking ?? Number.MAX_SAFE_INTEGER
      return rankA - rankB
    })
    .slice(0, limit)

  return (
    <div className={twMerge('flex flex-col', className)}>
      <PageHeader
        title={loc.no.users.title}
        description={loc.no.users.description}
        to={showLink ? '/users' : undefined}
        Icon={UsersIcon}
      />

      <UserRowList users={users} rankings={rankings} showPodium={showLink} />

      {showLink && <SeeMoreLink to='/users' />}

      {isModerator && !showLink && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              variant='ghost'
              size='sm'
              className='mt-2 w-fit text-muted-foreground'>
              <PlusIcon />
              {loc.no.user.create.title}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{loc.no.user.create.title}</DialogTitle>
              <DialogDescription>
                {loc.no.user.create.description}
              </DialogDescription>
            </DialogHeader>

            <UserForm
              id='createUserForm'
              variant='create'
              className='py-2'
              onSubmitResponse={success => success && setOpen(false)}
              disabled={isLoading}
            />

            <DialogFooter>
              <DialogClose asChild>
                <Button variant='outline' disabled={isLoading}>
                  {loc.no.common.cancel}
                </Button>
              </DialogClose>
              <Button type='submit' form='createUserForm' disabled={isLoading}>
                {loc.no.common.continue}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
