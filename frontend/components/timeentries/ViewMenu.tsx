import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import type { Filter, View } from '@/hooks/useView'
import type { GapType } from '@common/models/timeEntry'
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react'

const filters = {
  best: 'Beste',
  all: 'Alle',
  latest: 'Siste',
  average: 'Snitt',
}
const gaps = { interval: 'Interval', leader: 'Leader' }
export function ViewMenu({
  view,
  onChange,
  chugs = false,
}: Readonly<{ view: View; onChange: (view: View) => void; chugs?: boolean }>) {
  const choices: Filter[] = chugs ? ['all', 'best'] : ['best', 'all', 'latest']
  const label = (key: Filter) =>
    chugs && key === 'all' ? filters.average : filters[key]
  function options<T extends string>(
    title: string,
    values: T[],
    selected: T,
    name: (key: T) => string,
    select: (key: T) => void
  ) {
    return (
      <fieldset className='py-2'>
        <legend className='px-3 pt-2 text-sm font-semibold text-muted-foreground uppercase'>
          {title}
        </legend>
        {values.map(key => (
          <button
            type='button'
            aria-pressed={key === selected}
            key={key}
            className='flex h-10 w-full items-center justify-between rounded px-3 text-muted-foreground hover:bg-muted aria-pressed:text-foreground'
            onClick={() => select(key)}>
            {name(key)}
            {key === selected && <Check className='size-4 text-ring' />}
          </button>
        ))}
      </fieldset>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant='outline'>
          <SlidersHorizontal />
          {label(view.filter)} · {gaps[view.gap]}
          {view.driving && ' · Kjøretid'}
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-60 divide-y p-2'>
        {options(
          chugs ? 'Chuggetider' : 'Runder',
          choices,
          view.filter,
          label,
          filter => onChange({ ...view, filter })
        )}
        {options<GapType>(
          'Avstand',
          ['interval', 'leader'],
          view.gap,
          key => gaps[key],
          gap => onChange({ ...view, gap })
        )}
        {!chugs && (
          <label className='flex items-center justify-between px-3 py-4'>
            Kjøretid
            <Switch
              checked={view.driving}
              onCheckedChange={driving => onChange({ ...view, driving })}
            />
          </label>
        )}
      </PopoverContent>
    </Popover>
  )
}
