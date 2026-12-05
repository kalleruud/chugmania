import Combobox from '@/components/combobox'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { userToLookupItem } from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { Merge } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import ConfirmationButton from '../ConfirmationButton'
import { Label } from '../ui/label'
import UserRow from './UserRow'

type MergeUserProps = {
  user: UserInfo
  disabled?: boolean
  onMerged?: () => void
}

export default function MergeUser({
  user,
  disabled,
  onMerged,
}: Readonly<MergeUserProps>) {
  const { socket } = useConnection()
  const { users } = useData()
  const { loggedInUser } = useAuth()
  const [target, setTarget] = useState<UserInfo | null>(null)

  const isAdmin = loggedInUser?.role === 'admin'
  const candidates = (users ?? []).filter(
    candidate =>
      candidate.id !== user.id && (isAdmin || candidate.role !== 'admin')
  )

  function handleMerge() {
    if (!target) return
    toast.promise(
      socket
        .emitWithAck('merge_users', {
          type: 'MergeUsersRequest',
          source: user.id,
          target: target.id,
        })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          setTarget(null)
          onMerged?.()
          return r
        }),
      loc.no.user.merge.request
    )
  }

  return (
    <div className='flex flex-col gap-2'>
      <Label>{loc.no.user.merge.title}</Label>
      <div className='flex flex-col gap-2 rounded-md border border-dashed border-border p-3'>
        <p className='text-sm text-muted-foreground'>
          {loc.no.user.merge.description(getUserFullName(user))}
        </p>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <Combobox
            className='w-full min-w-0 sm:flex-1'
            placeholder={loc.no.user.merge.placeholder}
            selected={target}
            setSelected={value => setTarget(value ?? null)}
            limit={4}
            align='start'
            disabled={disabled}
            items={candidates.map(userToLookupItem)}
            CustomRow={props => <UserRow {...props} hideRanking />}
          />
          <ConfirmationButton
            variant='destructive'
            disabled={disabled || !target}
            onClick={handleMerge}>
            <Merge />
            {loc.no.user.merge.button}
          </ConfirmationButton>
        </div>
      </div>
    </div>
  )
}
