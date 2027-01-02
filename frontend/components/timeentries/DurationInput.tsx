import { Input } from '@/components/ui/input'
import { useRef, type KeyboardEvent } from 'react'
const DIGIT_KEYS = ['m10', 'm1', 's10', 's1', 'ms100', 'ms10', 'ms1']
const DIGIT = /^\d$/

export function DurationInput({
  label,
  digits,
  setDigits,
  disabled,
  small,
}: Readonly<{
  label: string
  digits: string[]
  setDigits: (value: string[]) => void
  disabled?: boolean
  small?: boolean
}>) {
  const inputs = useRef<HTMLInputElement[]>([])

  function enter(i: number, value: string) {
    if (value && !DIGIT.test(value)) return
    setDigits(digits.with(i, value))
    inputs.current[value ? i + 1 : i - 1]?.focus()
  }
  function handleKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (['Tab', 'Escape', 'Enter'].includes(e.key)) return
    e.preventDefault()
    if (e.key === 'ArrowLeft') inputs.current[i - 1]?.focus()
    else if (e.key === 'ArrowRight' || e.key === ' ')
      inputs.current[i + 1]?.focus()
    else if (e.key === 'Backspace' || e.key === 'Delete') enter(i, '')
    else enter(i, e.key)
  }

  return (
    <div
      data-slot='duration'
      data-size={small ? 'sm' : 'default'}
      role='group'
      aria-label={label}>
      {digits.map((d, i) => (
        <span key={DIGIT_KEYS[i]}>
          <Input
            ref={el => {
              if (el) inputs.current[i] = el
            }}
            disabled={disabled}
            aria-label={`${label} ${i + 1}`}
            value={d}
            onChange={e => enter(i, e.target.value.slice(-1))}
            placeholder='0'
            onKeyDown={e => handleKeyDown(i, e)}
            onFocus={e => e.currentTarget.select()}
            onClick={e => e.currentTarget.select()}
            inputMode='numeric'
            pattern={i === 0 || i === 2 ? '[0-5]' : '[0-9]'}
            maxLength={1}
          />
          {i === 1 && <span>:</span>}
          {i === 3 && <span>.</span>}
        </span>
      ))}
    </div>
  )
}
