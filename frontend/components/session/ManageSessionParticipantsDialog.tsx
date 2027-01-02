import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import Combobox from '@/components/combobox'
import NoItems from '@/components/NoItems'
import { Button } from '@/components/ui/button'
import { Dialog, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { FieldSet } from '@/components/ui/field'
import UserRow from '@/components/user/UserRow'
import { useConnection } from '@/contexts/ConnectionContext'
import { userToLookupItem } from '@/lib/lookup-utils'
import { updateSignup } from '@/lib/session-utils'
import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { CircleX, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { SessionResponse } from '../../../backend/database/schema'
import ResponseSelect from './ResponseSelect'

type ManageSessionParticipantsDialogProps = {
  availableUsers: UserInfo[]
  disabled?: boolean
  session: string
}

export default function ManageSessionParticipantsDialog({
  availableUsers,
  disabled,
  session,
}: Readonly<ManageSessionParticipantsDialogProps>) {
  const { socket, isConnected } = useConnection()
  const [pending, setPending] = useState(false)
  const [open, setOpen] = useState(false)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [selectedResponse, setSelectedResponse] =
    useState<SessionResponse>('yes')

  const selectedUsers = availableUsers.filter(user =>
    selectedUserIds.includes(user.id)
  )
  const selectableUsers = availableUsers.filter(
    user => !selectedUserIds.includes(user.id)
  )

  const canSubmit =
    isConnected && !disabled && !pending && selectedUsers.length > 0
  function handleAddParticipants() {
    if (!canSubmit) return
    setPending(true)

    toast.promise(
      Promise.all(
        selectedUsers.map(user =>
          updateSignup(socket, session, user.id, selectedResponse)
        )
      )
        .then(() => {
          setSelectedUserIds([])
          setOpen(false)
        })
        .finally(() => setPending(false)),
      loc.no.session.rsvp.manage.addRequest(selectedUsers.length)
    )
  }

  return (
    <Dialog
      open={open}
      onOpenChange={v => {
        if (!pending) setOpen(v)
      }}>
      <DialogTrigger asChild>
        <Button type='button' variant='outline' disabled={disabled}>
          <UserPlus data-icon='inline-start' />
          Legg til
        </Button>
      </DialogTrigger>
      <AppDialogContent
        aria-describedby={undefined}
        heading={loc.no.session.rsvp.manage.title}>
        <FieldSet className='flex min-w-0 flex-col gap-4' disabled={pending}>
          <Combobox
            placeholder={loc.no.session.rsvp.manage.userPlaceholder}
            emptyLabel={loc.no.common.noItems ?? undefined}
            items={selectableUsers.map(userToLookupItem)}
            selected={undefined}
            setSelected={user => {
              if (user) setSelectedUserIds(ids => [...ids, user.id])
            }}
            CustomRow={props => <UserRow {...props} hideRanking />}
          />

          {availableUsers.length === 0 && <NoItems />}

          {selectedUsers.length > 0 && (
            <div className='max-h-80 overflow-y-auto rounded-sm bg-card'>
              {selectedUsers.map(user => (
                <div
                  key={user.id}
                  className='flex items-center gap-2 border-b border-border/60 p-2 last:border-b-0'>
                  <UserRow
                    item={user}
                    hideLink
                    hideRanking
                    className='flex-1 py-2'
                  />
                  <Button
                    type='button'
                    size='icon'
                    variant='ghost'
                    aria-label={`Fjern ${user.firstName}`}
                    onClick={() =>
                      setSelectedUserIds(ids =>
                        ids.filter(id => id !== user.id)
                      )
                    }>
                    <CircleX data-icon='inline-start' />
                  </Button>
                </div>
              ))}
            </div>
          )}
          <ResponseSelect
            full
            value={selectedResponse}
            onChange={setSelectedResponse}
          />
        </FieldSet>
        <DialogFooter>
          <DialogCancel disabled={pending} />
          <Button
            type='button'
            onClick={handleAddParticipants}
            disabled={!canSubmit}>
            {loc.no.session.rsvp.manage.addSelected}
          </Button>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
