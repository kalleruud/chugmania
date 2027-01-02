import { useRef, type KeyboardEvent } from 'react'
import { twMerge } from 'tailwind-merge'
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

  const separator = twMerge(
    'font-kh-interface text-muted-foreground',
    small ? 'text-sm' : 'text-xl'
  )

  return (
    <div className='flex items-center justify-center gap-[min(1vw,4px)]'>
      {digits.map((d, i) => (
        <span
          key={DIGIT_KEYS[i]}
          className='flex items-center gap-[min(1vw,4px)]'>
          <input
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
            className={twMerge(
              'metric rounded-md border border-input bg-card text-center text-2xl tabular-nums caret-transparent transition selection:bg-transparent placeholder:text-muted-foreground invalid:border-red-500/30 invalid:bg-red-500/30 focus:border-primary focus:ring-ring',
              small
                ? 'h-9 w-[min(6vw,24px)] text-base'
                : 'h-[min(14vw,54px)] w-[min(9vw,36px)] text-[min(7vw,28px)]'
            )}
            inputMode='numeric'
            pattern={i === 0 || i === 2 ? '[0-5]' : '[0-9]'}
            maxLength={1}
          />
          {i === 1 && <span className={separator}>:</span>}
          {i === 3 && <span className={separator}>.</span>}
        </span>
      ))}
    </div>
  )
}
