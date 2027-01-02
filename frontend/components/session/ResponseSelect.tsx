import type { SessionResponse } from '@backend/database/schema'
import loc from '@common/locale/locales'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import { RESPONSE_OPTIONS } from './session-signup-utils'

export default function ResponseSelect({
  value,
  onChange,
  disabled,
  label = loc.no.session.rsvp.change,
  small,
  full,
}: Readonly<{
  value: SessionResponse
  onChange: (response: SessionResponse) => void
  disabled?: boolean
  label?: string
  small?: boolean
  full?: boolean
}>) {
  return (
    <Select
      value={value}
      onValueChange={v => {
        const option = RESPONSE_OPTIONS.find(o => o.response === v)
        if (option) onChange(option.response)
      }}
      disabled={disabled}>
      <SelectTrigger
        size={small ? 'sm' : 'default'}
        className={full ? 'w-full' : undefined}
        aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align={full ? undefined : 'end'}>
        <SelectGroup>
          {RESPONSE_OPTIONS.map(({ response, Icon }) => (
            <SelectItem key={response} value={response}>
              <Icon className='size-4' />
              {loc.no.session.rsvp.responses[response]}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
