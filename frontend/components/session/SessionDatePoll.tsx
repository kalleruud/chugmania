import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import ConfirmationButton from '@/components/ConfirmationButton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Card } from '@/components/ui/card'
import { Dialog, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Toggle } from '@/components/ui/toggle'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { editSession } from '@/lib/session-utils'
import loc from '@common/locale/locales'
import { isDatePollOpen, type SessionWithSignups } from '@common/models/session'
import { formatDateWithYear } from '@common/utils/date'
import { nb } from 'date-fns/locale/nb'
import { CalendarDaysIcon, CheckIcon, TriangleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'
import SessionUserGroup from './SessionUserGroup'

export default function SessionDatePoll({
  session,
}: Readonly<{ session: SessionWithSignups }>) {
  const { socket, isConnected } = useConnection()
  const { loggedInUser, isLoggedIn } = useAuth()
  const dateId = useId()
  const [voting, setVoting] = useState(false)
  const [selectedDate, setSelectedDate] = useState<string>()
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'
  const options = (session.dateOptions ?? []).toSorted((a, b) => a - b)
  const chosenDate = options.find(date => String(date) === selectedDate)

  const myDates = (
    session.dateVotes.find(v => isLoggedIn && v.user.id === loggedInUser.id)
      ?.dates ?? []
  ).filter(date => options.includes(date))
  const respondents = session.dateVotes.filter(v =>
    v.dates.some(date => options.includes(date))
  )
  const voters = (date: number) =>
    respondents.filter(v => v.dates.includes(date)).map(v => v.user)
  const maxVotes = Math.max(0, ...options.map(date => voters(date).length))

  async function emitVote(dates: number[]) {
    socket.timeout(10_000)
    const r = await socket.emitWithAck('vote_session_date', {
      session: session.id,
      dates,
    })
    if (!r.success) throw new Error(r.message)
  }

  function toggleVote(date: number) {
    if (voting || !isConnected) return
    setVoting(true)
    const dates = myDates.includes(date)
      ? myDates.filter(d => d !== date)
      : [...myDates, date]
    toast.promise(
      emitVote(dates).finally(() => setVoting(false)),
      loc.no.session.datePoll.voteRequest
    )
  }

  function chooseDate() {
    if (chosenDate === undefined) return
    editSession(
      socket,
      session.id,
      {
        date: new Date(chosenDate),
        dateVotingClosed: true,
        status: 'confirmed',
      },
      loc.no.session.datePoll.chooseRequest
    )
  }

  return (
    <div className='section grid grid-cols-1 gap-4 desktop:grid-cols-[2fr_1fr]'>
      <div className='toolbar col-span-full'>
        <div className='flex flex-col gap-1'>
          <h2>{loc.no.session.datePoll.title}</h2>
          <p className='text-sm text-muted-foreground'>
            {loc.no.session.datePoll.subtitle}
          </p>
        </div>
        {canEdit && <DateOptionsDialog session={session} />}
      </div>

      <div className='grid gap-2'>
        {options.map(date => {
          const dateVoters = voters(date)
          const heading = formatDateWithYear(new Date(date))
          const count = loc.no.session.datePoll.votes(dateVoters.length)
          const isSelected = myDates.includes(date)
          const isTop = maxVotes > 0 && dateVoters.length === maxVotes
          const percent =
            respondents.length > 0
              ? Math.round((dateVoters.length / respondents.length) * 100)
              : 0
          return (
            <Card
              key={date}
              className={twMerge(
                'relative isolate flex-row items-center gap-2 overflow-hidden p-3',
                isTop && 'border-up'
              )}>
              <Progress
                value={percent}
                aria-valuenow={percent}
                aria-label={heading}
                aria-valuetext={count}
                className='poll-progress'
                data-leading={isTop}
              />
              <Toggle
                variant='outline'
                aria-label={heading}
                pressed={isSelected}
                disabled={!isConnected || voting || !isLoggedIn}
                onPressedChange={() => toggleVote(date)}>
                {isSelected && <CheckIcon />}
              </Toggle>
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant='ghost'
                    data-action='poll-action'
                    type='button'
                    className='flex min-w-0 flex-1 cursor-pointer items-center gap-2 self-stretch rounded-sm text-start focus-visible:outline-2 focus-visible:outline-primary'>
                    <span className='flex min-w-0 flex-1 flex-col'>
                      <span className='truncate font-semibold capitalize'>
                        {heading}
                      </span>
                      <span className='text-sm text-muted-foreground tabular-nums'>
                        {count}
                      </span>
                    </span>
                    <span className='text-sm tabular-nums'>{percent}%</span>
                  </Button>
                </DialogTrigger>
                <AppDialogContent
                  heading={heading}
                  description={count}
                  className='[&_[data-slot=dialog-title]]:capitalize'>
                  <DateVoters date={date} votes={session.dateVotes} />
                </AppDialogContent>
              </Dialog>
            </Card>
          )
        })}
      </div>

      {canEdit && (
        <Card className='gap-3 self-start p-4'>
          <Field>
            <FieldLabel htmlFor={dateId}>Velg dato</FieldLabel>
            <Select
              value={String(chosenDate ?? '')}
              onValueChange={setSelectedDate}>
              <SelectTrigger id={dateId} className='w-full min-w-0'>
                <SelectValue
                  placeholder={loc.no.session.datePoll.choosePlaceholder}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {options.map(date => (
                    <SelectItem key={date} value={String(date)}>
                      <span className='capitalize'>
                        {formatDateWithYear(new Date(date))}
                      </span>
                      <span className='text-muted-foreground'>
                        {loc.no.session.datePoll.votes(voters(date).length)}
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <ConfirmationButton
              disabled={!isConnected || chosenDate === undefined}
              onClick={chooseDate}>
              {loc.no.session.datePoll.choose}
            </ConfirmationButton>
            <FieldDescription>
              {loc.no.session.datePoll.chooseHint}
            </FieldDescription>
          </Field>
        </Card>
      )}
    </div>
  )
}

function DateVoters({
  date,
  votes,
}: Readonly<{ date: number; votes: SessionWithSignups['dateVotes'] }>) {
  const canAttend = votes.filter(v => v.dates.includes(date))
  const cannotAttend = votes.filter(v => !v.dates.includes(date))
  const groups = [
    { title: loc.no.session.datePoll.canAttend, votes: canAttend },
    { title: loc.no.session.datePoll.cannotAttend, votes: cannotAttend },
  ]

  return (
    <div className='-mx-6 -mb-6 flex min-h-0 flex-col gap-4 overflow-y-auto px-6 pb-6'>
      {groups.map(({ title, votes }) => (
        <SessionUserGroup
          key={title}
          title={title}
          items={votes.map(({ user }) => ({ key: user.id, user }))}
          stickyTitle
        />
      ))}
    </div>
  )
}

export function DateOptionsDialog({
  session,
}: Readonly<{ session: SessionWithSignups }>) {
  const { socket, isConnected } = useConnection()
  const options = session.dateOptions ?? []
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Date[]>([])

  function handleOpenChange(isOpen: boolean) {
    setOpen(isOpen)
    if (isOpen) setSelected(options.map(date => new Date(date)))
  }

  const isPollOpen = isDatePollOpen(session)

  function handleSave() {
    const time = new Date(session.date ?? options.at(0) ?? Date.now())
    const dates = selected.map(day => {
      const existing = options.find(
        option => new Date(option).toDateString() === day.toDateString()
      )
      if (existing !== undefined) return existing
      const date = new Date(day)
      date.setHours(time.getHours(), time.getMinutes(), 0, 0)
      return date.getTime()
    })
    setOpen(false)
    if (dates.length === 0 && !isPollOpen) return
    editSession(
      socket,
      session.id,
      {
        date: null,
        status: 'tentative',
        dateOptions: dates,
        dateVotingClosed: false,
      },
      loc.no.session.datePoll.saveRequest
    )
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size='sm' variant='outline' disabled={!isConnected}>
          <CalendarDaysIcon data-icon='inline-start' />
          {loc.no.session.datePoll.edit}
        </Button>
      </DialogTrigger>
      <AppDialogContent
        heading={loc.no.session.datePoll.edit}
        description={loc.no.session.datePoll.description}>
        <Calendar
          locale={nb}
          className='mx-auto'
          mode='multiple'
          showOutsideDays
          showWeekNumber
          defaultMonth={selected[0]}
          disabled={{ before: new Date() }}
          selected={selected}
          onSelect={days => setSelected(days ?? [])}
        />
        {!isPollOpen && (
          <Alert variant='destructive'>
            <TriangleAlert className='size-4 shrink-0 text-primary' />
            <AlertDescription>
              {loc.no.session.datePoll.warning}
            </AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <DialogCancel />
          <Button
            disabled={!isConnected || (isPollOpen && selected.length === 0)}
            onClick={handleSave}>
            {loc.no.common.continue}
          </Button>
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
