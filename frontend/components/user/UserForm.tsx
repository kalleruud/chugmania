import { FieldGroup } from '@/components/ui/field'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { type UserInfo } from '@common/models/user'
import { useState, type ComponentProps, type SubmitEvent } from 'react'
import { toast } from 'sonner'
import type { UserRole } from '../../../backend/database/schema'
import { CalendarField, Field, SelectField } from '../FormFields'

type UserFormProps = {
  user?: UserInfo
  variant: 'login' | 'create' | 'edit'
  onSubmitResponse?: (success: boolean) => void
} & ({ variant: 'edit'; user: UserInfo } | { variant: 'login' | 'create' }) &
  ComponentProps<'form'>

export default function UserForm({
  user,
  variant,
  className,
  onSubmitResponse,
  onSubmit,
  ...rest
}: Readonly<UserFormProps>) {
  const { socket, isConnected } = useConnection()
  const { login, loggedInUser, isLoggedIn } = useAuth()

  const [email, setEmail] = useState(user?.email ?? '')
  const [firstName, setFirstName] = useState(user?.firstName ?? '')
  const [lastName, setLastName] = useState(user?.lastName ?? '')
  const [shortName, setShortName] = useState(user?.shortName ?? '')
  const [newPassword, setNewPassword] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>(user?.role ?? 'user')
  const [createdAt, setCreatedAt] = useState<Date | undefined>(
    user?.createdAt ? new Date(user.createdAt) : undefined
  )

  const isAdmin = isLoggedIn && loggedInUser.role === 'admin'

  const isEditing = variant === 'edit'
  const isCreating = variant === 'create'
  const isLoggingIn = variant === 'login'

  const [pending, setPending] = useState(false)
  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending) return
    if (!isConnected) return toast.error(loc.no.broadcast.offline)
    if (variant === 'login') {
      login?.({ email, password }).then(() => onSubmitResponse?.(isLoggedIn))
      return
    }
    setPending(true)
    const fields = {
      email,
      firstName,
      lastName,
      shortName,
      password,
      role,
      createdAt,
    }
    socket.timeout(10_000)
    const request =
      variant === 'edit'
        ? socket.emitWithAck('edit_user', {
            id: user.id,
            ...fields,
            newPassword,
          })
        : socket.emitWithAck('register', fields)
    return toast.promise(
      request
        .finally(() => setPending(false))
        .then(r => {
          onSubmitResponse?.(r.success)
          if (!r.success) throw new Error(r.message)
          return r
        }),
      loc.no.user[variant].request
    )
  }

  return (
    <form className={className} onSubmit={onSubmit ?? handleSubmit} {...rest}>
      <FieldGroup className='gap-5'>
        <Field
          id='email'
          name={loc.no.user.form.email}
          type='email'
          disabled={pending}
          required
          value={email}
          onChange={e => setEmail(e.target.value.toLowerCase())}
          placeholder='deg@eksempel.no'
        />

        <div
          className='grid grid-cols-2 gap-x-3 gap-y-5'
          hidden={!isEditing && !isCreating}>
          <Field
            id='first_name'
            name={loc.no.user.form.firstName}
            type='text'
            disabled={pending}
            required
            hidden={isLoggingIn}
            value={firstName}
            onChange={e => setFirstName(e.target.value)}
            placeholder='Ola'
          />

          <Field
            id='last_name'
            name={loc.no.user.form.lastName}
            type='text'
            disabled={pending}
            required
            hidden={isLoggingIn}
            value={lastName}
            onChange={e => setLastName(e.target.value)}
            placeholder='Nordmann'
          />

          <Field
            id='short_name'
            name={loc.no.user.form.shortName}
            type='text'
            disabled={pending}
            minLength={2}
            maxLength={4}
            required
            hidden={isLoggingIn}
            value={shortName}
            onChange={e => setShortName(e.target.value.toUpperCase())}
            placeholder='NOR'
          />

          <SelectField
            id='role'
            hidden={!isAdmin}
            disabled={pending}
            required
            value={role}
            onValueChange={setRole}
            name={loc.no.user.form.role}
            entries={loc.no.user.role}
          />
        </div>

        <div className='order-last' hidden={!isAdmin}>
          <div>
            <CalendarField
              id='created_at'
              selected={createdAt}
              onSelect={setCreatedAt}
              disabled={pending}
              name={loc.no.user.form.createdAt}
            />
          </div>
        </div>

        <div className='flex gap-2'>
          <Field
            id='password'
            name={
              isEditing
                ? loc.no.user.form.oldPassword
                : loc.no.user.form.password
            }
            type='password'
            minLength={8}
            disabled={pending}
            required
            hidden={isAdmin && !isCreating}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder='•••••••••••'
          />

          <Field
            id='new_password'
            name={loc.no.user.form.newPassword}
            type='password'
            minLength={8}
            disabled={pending}
            value={newPassword}
            hidden={!isEditing}
            onChange={e => setNewPassword(e.target.value)}
            placeholder='•••••••••••'
          />
        </div>
      </FieldGroup>
    </form>
  )
}
