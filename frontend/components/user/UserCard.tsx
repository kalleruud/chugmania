import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { type UserInfo } from '@common/models/user'
import { PencilIcon } from '@heroicons/react/24/solid'
import { Award, LogOut, Minus, Trash2 } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'
import ConfirmationButton from '../ConfirmationButton'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog'
import { Spinner } from '../ui/spinner'
import MergeUser from './MergeUser'
import UserForm from './UserForm'

type UserCardProps = {
  user: UserInfo
} & ComponentProps<'div'>

export default function UserCard({
  user,
  className,
  ...props
}: Readonly<UserCardProps>) {
  const { logout, isLoading, loggedInUser } = useAuth()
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
  const canMerge =
    (isAdmin || loggedInUser?.role === 'moderator') &&
    (isAdmin || user.role !== 'admin')

  const handleDeleteUser = () => {
    toast.promise(
      socket
        .emitWithAck('delete_user', {
          type: 'DeleteUserRequest',
          id: user.id,
        })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          return r
        }),
      {
        loading: 'Sletter bruker...',
        success: 'Brukeren ble slettet',
        error: (err: Error) => `Sletting feilet: ${err.message}`,
      }
    )
  }

  return (
    <div className={twMerge('flex flex-col gap-4', className)} {...props}>
      <div className='flex flex-col items-center justify-center gap-2'>
        <div className='flex flex-col items-center'>
          <h1 className='z-1 -mb-6 pt-4 font-northwell text-6xl text-primary normal-case'>
            {user.firstName}
          </h1>
          <h1 className='font-f1 uppercase'>{user.lastName}</h1>
        </div>

        <div className='flex gap-2 font-f1 font-bold text-muted-foreground'>
          <span>{user.shortName ?? '-'}</span>

          <span className='border-r' />

          <div
            className={twMerge(
              '-mb-0.5 flex items-center justify-end gap-0.5 font-kh-interface text-muted-foreground tabular-nums',
              ranking?.ranking === 1 && 'text-yellow-400',
              ranking?.ranking === 2 && 'text-gray-300',
              ranking?.ranking === 3 && 'text-amber-600'
            )}>
            <span>#</span>
            {ranking?.ranking ? (
              <span className='font-black'>{ranking.ranking}</span>
            ) : (
              <Minus className='size-4' />
            )}
          </div>

          <span className='border-r' />

          <div className='flex items-center gap-1'>
            <Award className='size-4' />
            {ranking?.totalRating ? (
              <span className='truncate text-sm'>
                {ranking.totalRating.toFixed()}
              </span>
            ) : (
              <Minus className='size-4' />
            )}
          </div>
        </div>
      </div>

      {(canEdit || canMerge) && (
        <div className='flex justify-center gap-2'>
          {canEdit && (
            <ConfirmationButton
              variant='destructive'
              size='sm'
              disabled={isSelf || isLoading}
              onClick={handleDeleteUser}>
              <Trash2 />
              {loc.no.common.delete}
            </ConfirmationButton>
          )}

          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button variant='outline' size='sm'>
                <PencilIcon />
                {loc.no.common.edit}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{loc.no.user.edit.title}</DialogTitle>
                <DialogDescription>
                  {loc.no.user.edit.description}
                </DialogDescription>
              </DialogHeader>

              {canEdit && (
                <UserForm
                  id='editForm'
                  variant='edit'
                  user={user}
                  className='py-2'
                  onSubmitResponse={() => setOpen(false)}
                  disabled={isLoading}
                />
              )}

              {canMerge && (
                <MergeUser
                  user={user}
                  disabled={isLoading}
                  onMerged={() => setOpen(false)}
                />
              )}

              <DialogFooter>
                <DialogClose asChild>
                  <Button variant='outline' disabled={isLoading}>
                    {loc.no.common.cancel}
                  </Button>
                </DialogClose>
                {canEdit && (
                  <ConfirmationButton form='editForm' disabled={isLoading}>
                    {loc.no.common.continue}
                  </ConfirmationButton>
                )}
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {isSelf && (
            <Button onClick={logout} variant='destructive' size='sm'>
              <LogOut />
              {loc.no.user.logout.title}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
