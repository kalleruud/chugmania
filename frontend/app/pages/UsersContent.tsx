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
import { Item, ItemContent, ItemMedia } from '@/components/ui/item'
import { Skeleton } from '@/components/ui/skeleton'
import PlayerStandings from '@/components/user/PlayerStandings'
import UserForm from '@/components/user/UserForm'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { PlusIcon, UsersIcon } from '@heroicons/react/24/solid'
import { useState, type ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'

export type UsersContentProps = {
  limit?: number
  showAll?: boolean
  showLink?: boolean
} & ComponentProps<'div'>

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

      <PlayerStandings users={users} />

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
