import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Filter, View } from '@/hooks/useView'
import type { GapType } from '@common/models/timeEntry'
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react'
import { useId } from 'react'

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
  const driveId = useId()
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
      <FieldSet className='view-options'>
        <FieldLegend variant='label'>{title}</FieldLegend>
        <ToggleGroup
          type='single'
          orientation='vertical'
          spacing={1}
          aria-label={title}
          value={selected}
          onValueChange={value => {
            const key = values.find(v => v === value)
            if (key) select(key)
          }}>
          {values.map(key => (
            <ToggleGroupItem key={key} value={key}>
              {name(key)}
              {key === selected && <Check data-icon='inline-end' />}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </FieldSet>
    )
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant='outline'>
          <SlidersHorizontal data-icon='inline-start' />
          {label(view.filter)} · {gaps[view.gap]}
          {view.driving && ' · Kjøretid'}
          <ChevronDown data-icon='inline-end' />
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
          <Field orientation='horizontal' className='justify-between px-3 py-4'>
            <FieldLabel htmlFor={driveId}>Kjøretid</FieldLabel>
            <Switch
              id={driveId}
              checked={view.driving}
              onCheckedChange={driving => onChange({ ...view, driving })}
            />
          </Field>
        )}
      </PopoverContent>
    </Popover>
  )
}
