import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { matchesLookup } from '@/lib/lookup-utils'
import { Check, ChevronDown, Lock } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import type { ComboboxLookupItem } from '../combobox'

export default function RunSelector<T extends ComboboxLookupItem>({
  label,
  items,
  value,
  disabled,
  onChange,
  children,
  optional,
  prefix,
}: Readonly<{
  label: string
  items: T[]
  value?: string | null
  disabled?: boolean
  onChange: (item: T | null) => void
  children: ReactNode
  optional?: boolean
  prefix?: (item: T) => ReactNode
}>) {
  const [open, setOpen] = useState(false)
  function choose(item: T | null) {
    onChange(item)
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          variant='ghost'
          data-action='run-selector'
          type='button'
          disabled={disabled}
          className='relative flex min-h-9 max-w-full min-w-0 text-left'>
          {children}
          {disabled ? (
            <Lock />
          ) : (
            <ChevronDown className='text-muted-foreground' />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className='w-[min(352px,calc(100vw-2rem))] p-0'
        align='start'>
        <Command
          label={label}
          filter={(_, search, tags) => Number(matchesLookup(tags, search))}>
          <CommandInput placeholder={label} />
          <CommandList className='max-h-[min(244px,calc(var(--radix-popover-content-available-height)-3rem))] p-1'>
            <CommandEmpty>Ingen treff</CommandEmpty>
            <CommandGroup className='p-0'>
              {optional && (
                <CommandItem keywords={['Ingen']} onSelect={() => choose(null)}>
                  Ingen
                </CommandItem>
              )}
              {items.map(item => (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  keywords={item.tags}
                  onSelect={() => choose(item)}
                  className={twMerge(
                    'min-h-11 text-base',
                    item.id === value && 'bg-selected-background'
                  )}>
                  {prefix?.(item)}
                  <span className='truncate'>{item.label}</span>
                  <span className='ml-auto max-w-[45%] shrink-0 truncate font-kh-interface text-sm text-muted-foreground'>
                    {item.sublabel}
                  </span>
                  {item.id === value && <Check className='text-ring' />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
