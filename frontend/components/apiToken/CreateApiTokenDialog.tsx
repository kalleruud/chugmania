import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import {
  FieldGroup,
  FieldTitle,
  Field as FormField,
} from '@/components/ui/field'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  defaultApiTokenExpiry,
  MAX_API_TOKEN_NAME_LENGTH,
} from '@common/models/apiToken'
import { DEFAULT_ZONE, formatDateWithYear } from '@common/utils/date'
import { ChevronDownIcon } from '@heroicons/react/24/solid'
import { nb } from 'date-fns/locale/nb'
import { DateTime } from 'luxon'
import { useState, type SubmitEvent } from 'react'
import { toast } from 'sonner'
import { Field } from '../FormFields'
import { Button } from '../ui/button'
import { Calendar } from '../ui/calendar'
import { Dialog, DialogFooter } from '../ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group'

type ExpiryMode = 'date' | 'never'

export default function CreateApiTokenDialog({
  open,
  onOpenChange,
  onCreated,
}: Readonly<{
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (value: string) => void
}>) {
  const { socket } = useConnection()
  const [name, setName] = useState('')
  const [mode, setMode] = useState<ExpiryMode>('date')
  const [selectedDate, setSelectedDate] = useState<Date>()
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const today = DateTime.now().setZone(DEFAULT_ZONE)
  const date = selectedDate ?? defaultApiTokenExpiry(today.toJSDate())

  const reset = () => {
    setName('')
    setMode('date')
    setSelectedDate(undefined)
  }

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    const expiresAt = selectedDate
      ? DateTime.fromJSDate(selectedDate, { zone: DEFAULT_ZONE })
          .endOf('day')
          .toMillis()
      : undefined
    const request = socket
      .emitWithAck('create_api_token', {
        name,
        expiresAt: mode === 'never' ? null : expiresAt,
      })
      .then(r => {
        if (!r.success) throw new Error(r.message)
        return r
      })
    toast.promise(request, loc.no.apiTokens.createRequest)
    const response = await request.catch(() => undefined)
    setIsSubmitting(false)
    if (!response) return
    reset()
    onOpenChange(false)
    onCreated(response.value)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <AppDialogContent
        heading={loc.no.apiTokens.createTitle}
        description={loc.no.apiTokens.createDescription}>
        <form id='createApiTokenForm' className='py-2' onSubmit={handleSubmit}>
          <FieldGroup className='gap-4'>
            <Field
              id='apiTokenName'
              name={loc.no.apiTokens.name}
              placeholder={loc.no.apiTokens.namePlaceholder}
              value={name}
              maxLength={MAX_API_TOKEN_NAME_LENGTH}
              onChange={e => setName(e.target.value)}
              required
              autoFocus
            />

            <FormField className='gap-2'>
              <FieldTitle>{loc.no.apiTokens.expiry}</FieldTitle>
              <div className='flex flex-col items-start gap-2'>
                <ToggleGroup
                  aria-label={loc.no.apiTokens.expiry}
                  type='single'
                  value={mode}
                  onValueChange={value => {
                    if (value === 'date' || value === 'never') setMode(value)
                  }}
                  variant='outline'>
                  <ToggleGroupItem value='date'>
                    {loc.no.apiTokens.expiryDate}
                  </ToggleGroupItem>
                  <ToggleGroupItem value='never'>
                    {loc.no.apiTokens.expiryNever}
                  </ToggleGroupItem>
                </ToggleGroup>

                {mode === 'date' && (
                  <Popover open={isPickerOpen} onOpenChange={setIsPickerOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant='outline'
                        className='w-full justify-between font-normal'>
                        {formatDateWithYear(date)}
                        <ChevronDownIcon data-icon='inline-end' />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent
                      className='w-auto overflow-hidden p-0'
                      align='start'>
                      <Calendar
                        locale={nb}
                        mode='single'
                        timeZone={DEFAULT_ZONE}
                        required
                        showOutsideDays
                        showWeekNumber
                        selected={date}
                        defaultMonth={date}
                        disabled={{
                          before: today
                            .plus({ days: 1 })
                            .startOf('day')
                            .toJSDate(),
                        }}
                        onSelect={selected => {
                          setSelectedDate(selected)
                          setIsPickerOpen(false)
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            </FormField>
          </FieldGroup>
        </form>

        <DialogFooter>
          <DialogCancel disabled={isSubmitting} />
          <Button
            type='submit'
            form='createApiTokenForm'
            disabled={isSubmitting || !name.trim()}>
            {loc.no.apiTokens.submit}
          </Button>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
