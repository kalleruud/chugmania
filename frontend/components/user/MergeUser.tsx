import Combobox from '@/components/combobox'
import { Field, FieldTitle } from '@/components/ui/field'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { userToLookupItem } from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { Merge } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import ConfirmationButton from '../ConfirmationButton'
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
  const [target, setTarget] = useState<UserInfo | null>(null)

  const candidates = (users ?? []).filter(candidate => candidate.id !== user.id)

  function handleMerge() {
    if (!target) return
    toast.promise(
      socket
        .emitWithAck('merge_users', {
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
    <Field className='gap-2'>
      <FieldTitle>{loc.no.user.merge.title}</FieldTitle>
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
            <Merge data-icon='inline-start' />
            {loc.no.user.merge.button}
          </ConfirmationButton>
        </div>
      </div>
    </Field>
  )
}
