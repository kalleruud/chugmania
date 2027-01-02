import type { useRsvp } from '@/hooks/useRsvp'
import loc from '@common/locale/locales'
import { CircleCheck } from 'lucide-react'
import { Button } from '../ui/button'
import ResponseSelect from './ResponseSelect'

export default function SessionSignupButton({
  signup,
  disabled,
  handleRsvp,
  isPollOpen,
}: Readonly<ReturnType<typeof useRsvp>>) {
  if (isPollOpen) return undefined
  if (!signup)
    return (
      <Button
        type='button'
        variant={disabled ? 'outline' : 'default'}
        disabled={disabled}
        onClick={() => handleRsvp('yes')}>
        <CircleCheck data-icon='inline-start' />
        {loc.no.session.rsvp.signup}
      </Button>
    )

  return (
    <ResponseSelect
      value={signup.response}
      onChange={handleRsvp}
      disabled={disabled}
    />
  )
}
