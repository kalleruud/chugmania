import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { matchesLookup } from '@/lib/lookup-utils'
import { ChevronsUpDown } from 'lucide-react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './ui/command'

import { useMemo, useState, type ComponentProps, type ReactNode } from 'react'
import type { BaseRowProps } from './row/RowProps'
import { Button } from './ui/button'

export type ComboboxProps<T extends ComboboxLookupItem> = {
  placeholder: string
  emptyLabel?: string
  items: T[]
  selected: T | null | undefined
  limit?: number
  disabled?: boolean
  className?: string
  setSelected: (value: T | null | undefined) => void
  align?: ComponentProps<typeof PopoverContent>['align']
  CustomRow: (props: BaseRowProps<T>) => ReactNode
}

export type ComboboxLookupItem = {
  id: string
  label?: string
  sublabel?: string | null
  tags?: string[]
}

export default function Combobox<T extends ComboboxLookupItem>({
  placeholder,
  emptyLabel,
  items,
  selected,
  disabled,
  limit,
  setSelected,
  className,
  align,
  CustomRow,
}: Readonly<ComboboxProps<T>>) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const results = useMemo(
    () =>
      items.filter(item => matchesLookup(item.tags, search)).slice(0, limit),
    [items, search, limit]
  )

  function onSelect(item: T) {
    setSelected(item.id === selected?.id ? undefined : item)
    setSearch('')
    setOpen(false)
  }
  return (
    <div className={className}>
      <Popover open={open} onOpenChange={setOpen} modal={true}>
        <PopoverTrigger asChild>
          <Button
            className='flex h-fit w-full items-center justify-between gap-2 p-4 has-[>svg]:px-4'
            variant='outline'
            disabled={disabled}
            aria-expanded={open}
            type='button'>
            {!selected && (
              <span className='whitespace-normal text-muted-foreground'>
                {placeholder}
              </span>
            )}

            {selected && (
              <CustomRow
                item={selected}
                hideLink
                className='min-w-0 flex-1 p-0'
              />
            )}

            {!disabled && (
              <ChevronsUpDown className='size-4 flex-none text-muted-foreground' />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className='w-sm max-w-[calc(100vw-1rem)] bg-popover/90 p-0 backdrop-blur-xl'
          align={align}>
          <Command shouldFilter={false} label={placeholder}>
            <CommandInput
              placeholder='Søk...'
              value={search}
              onValueChange={setSearch}
              maxLength={64}
              inputMode='search'
            />
            <CommandList className='max-h-[min(256px,calc(var(--radix-popover-content-available-height)-3rem))] p-1'>
              <CommandEmpty>{emptyLabel ?? 'Ingen treff'}</CommandEmpty>
              <CommandGroup className='p-0'>
                {results.map(item => (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => onSelect(item)}
                    className='p-0'>
                    <CustomRow
                      item={item}
                      className='w-full px-2 py-3'
                      hideLink
                      highlight={item.id === selected?.id}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}
