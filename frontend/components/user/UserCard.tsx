import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { PencilIcon } from '@heroicons/react/24/solid'
import { Trash2 } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'
import ConfirmationButton from '../ConfirmationButton'
import { Button } from '../ui/button'
import { Dialog, DialogFooter } from '../ui/dialog'
import { Spinner } from '../ui/spinner'
import MergeUser from './MergeUser'
import UserForm from './UserForm'

type UserCardProps = {
  home?: boolean
  user: UserInfo
} & ComponentProps<'div'>

export default function UserCard({
  user,
  home,
  className,
  ...props
}: Readonly<UserCardProps>) {
  const { isLoading, loggedInUser } = useAuth()
  const { rankings, isLoadingData } = useData()
  const { socket } = useConnection()
  const [open, setOpen] = useState(false)

  if (isLoadingData) {
    return <Spinner className='size-4' />
  }

  const ranking = rankings.find(r => r.user === user.id)

  const isSelf = loggedInUser?.id === user.id
  const isAdmin = loggedInUser?.role === 'admin'
  const canEdit = isSelf || isAdmin

  const handleDeleteUser = () => {
    toast.promise(
      socket
        .emitWithAck('delete_user', {
          id: user.id,
        })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          return r
        }),
      {
        loading: 'Sletter bruker...',
        error: (err: Error) => `Sletting feilet: ${err.message}`,
      }
    )
  }

  const name = (
    <div className='min-w-0'>
      <div className='relative -mb-4 font-northwell text-6xl leading-none wrap-anywhere text-selected-text desktop:-mb-8 desktop:text-8xl'>
        {user.firstName}
      </div>
      <h1
        aria-label={getUserFullName(user)}
        className='text-4xl wrap-anywhere desktop:text-7xl'>
        {user.lastName}
      </h1>
    </div>
  )
  return (
    <div
      className={twMerge(
        'section relative flex flex-col gap-6 desktop:flex-row desktop:items-end desktop:justify-between',
        className
      )}
      {...props}>
      {home ? (
        <Link className='min-w-0' to={'/users/' + user.id}>
          {name}
        </Link>
      ) : (
        name
      )}
      <dl className='flex shrink-0 flex-wrap gap-y-3 divide-x'>
        {['Plassering', 'Rating', 'Visningsnavn'].map((label, index) => (
          <div
            key={label}
            className='flex flex-col-reverse gap-2 px-4 first:pl-0 last:pr-0 desktop:px-6'>
            <dt className='text-sm text-muted-foreground'>{label}</dt>
            <dd
              className={twMerge(
                'metric text-3xl desktop:text-4xl',
                index === 0 &&
                  ['', 'text-gold', 'text-silver', 'text-bronze'][
                    ranking?.ranking ?? 0
                  ]
              )}>
              {
                [
                  ranking ? `#${ranking.ranking}` : '–',
                  ranking?.totalRating.toFixed() ?? '–',
                  user.shortName || '–',
                ][index]
              }
            </dd>
          </div>
        ))}
      </dl>
      {!home && canEdit && (
        <div className='flex gap-2 desktop:absolute desktop:-top-11 desktop:right-8'>
          <Button variant='outline' size='sm' onClick={() => setOpen(true)}>
            <PencilIcon data-icon='inline-start' />
            {loc.no.common.edit}
          </Button>
          <EditPlayer open={open} onOpenChange={setOpen} user={user} />
          {isAdmin && !isSelf && (
            <ConfirmationButton
              variant='destructive'
              size='sm'
              disabled={isLoading}
              onClick={handleDeleteUser}>
              <Trash2 data-icon='inline-start' />
              {loc.no.common.delete}
            </ConfirmationButton>
          )}
        </div>
      )}
    </div>
  )
}
export function EditPlayer({
  user,
  open,
  onOpenChange: setOpen,
}: Readonly<{
  user: UserInfo
  open: boolean
  onOpenChange: (open: boolean) => void
}>) {
  const { loggedInUser, isLoading } = useAuth()
  const isAdmin = loggedInUser?.role === 'admin'
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <AppDialogContent
        heading={loc.no.user.edit.title}
        description={loc.no.user.edit.description}>
        <UserForm
          id='editForm'
          variant='edit'
          user={user}
          className='py-2'
          onSubmitResponse={success => success && setOpen(false)}
        />

        {isAdmin && (
          <MergeUser
            user={user}
            disabled={isLoading}
            onMerged={() => setOpen(false)}
          />
        )}

        <DialogFooter>
          <DialogCancel disabled={isLoading} />
          <ConfirmationButton form='editForm' disabled={isLoading}>
            {loc.no.common.continue}
          </ConfirmationButton>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
