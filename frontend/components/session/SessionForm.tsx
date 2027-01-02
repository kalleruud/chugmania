import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import { useState, type ComponentProps, type SubmitEvent } from 'react'
import { toast } from 'sonner'
import type { SessionStatus } from '../../../backend/database/schema'
import { CalendarField, Field, SelectField, TextField } from '../FormFields'

type SessionFormProps = {
  session?: SessionWithSignups
  onSubmitResponse?: (success: boolean) => void
} & ({ variant: 'edit'; session: SessionWithSignups } | { variant: 'create' }) &
  ComponentProps<'form'>

export default function SessionForm({
  session,
  variant,
  className,
  onSubmitResponse,
  ...rest
}: Readonly<SessionFormProps>) {
  const { socket, isConnected } = useConnection()
  const { loggedInUser, isLoggedIn } = useAuth()

  const [name, setName] = useState(session?.name ?? '')
  const [description, setDescription] = useState(session?.description ?? '')
  const [date, setDate] = useState<Date | undefined>(() => {
    if (!session) return new Date()
    return session.date ? new Date(session.date) : undefined
  })
  const [location, setLocation] = useState(session?.location ?? '')
  const [status, setStatus] = useState<SessionStatus>(
    session?.status ?? 'confirmed'
  )

  const isAdmin = isLoggedIn && loggedInUser.role === 'admin'
  const isModerator = isLoggedIn && loggedInUser.role === 'moderator'
  const canCreate = isAdmin || isModerator

  function selectDate(next: Date | undefined) {
    if (!date && next && status === 'tentative' && variant === 'create')
      setStatus('confirmed')
    setDate(next)
  }

  function clearDate() {
    setDate(undefined)
    setStatus('tentative')
  }

  const [pending, setPending] = useState(false)
  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()

    if (pending) return
    if (!isConnected) return toast.error(loc.no.broadcast.offline)
    if (!canCreate) {
      toast.error(loc.no.error.messages.insufficient_permissions)
      return
    }
    setPending(true)
    const fields = {
      name,
      description: description || undefined,
      date: date ?? null,
      location: location || undefined,
      status,
    }
    socket.timeout(10_000)
    const request =
      variant === 'create'
        ? socket.emitWithAck('create_session', fields)
        : socket.emitWithAck('edit_session', { id: session.id, ...fields })
    return toast.promise(
      request
        .finally(() => setPending(false))
        .then(r => {
          onSubmitResponse?.(r.success)
          if (!r.success) throw new Error(r.message)
          return r
        }),
      variant === 'create'
        ? loc.no.session.create.request
        : loc.no.session.editRequest
    )
  }

  return (
    <form className={className} onSubmit={handleSubmit} {...rest}>
      <FieldGroup className='gap-4'>
        <Field
          id='name'
          name={loc.no.session.form.name}
          type='text'
          disabled={pending}
          required
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder='Mine favorite baner'
        />

        <CalendarField
          id='date'
          name={loc.no.session.form.date}
          selected={date}
          onSelect={selectDate}
          placeholder={loc.no.session.datePoll.pendingDate}
          onClear={clearDate}
          disabled={pending}
        />

        <Field
          id='location'
          name={loc.no.session.form.location}
          type='text'
          disabled={pending}
          value={location}
          onChange={e => setLocation(e.target.value)}
          placeholder='Oslo, Stasjonsgata 10'
        />

        <SelectField
          id='status'
          name={loc.no.session.form.status}
          disabled={pending}
          required
          value={status}
          onValueChange={setStatus}
          entries={loc.no.session.statusOptions}
        />

        <TextField
          id='description'
          name={loc.no.session.form.description}
          disabled={pending}
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder='En kort beskrivelse av sesjonen. Støtter Markdown.'
        />
      </FieldGroup>
    </form>
  )
}
