import { TextField } from '@/components/FormFields'
import Combobox from '@/components/combobox'
import { SessionRow } from '@/components/session/SessionRow'
import { TrackRow } from '@/components/track/TrackRow'
import UserRow from '@/components/user/UserRow'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import {
  getId,
  sessionToLookupItem,
  trackToLookupItem,
  userToLookupItem,
} from '@/lib/lookup-utils'
import type { MatchStage } from '@backend/database/schema'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import type {
  CreateMatchRequest,
  EditMatchRequest,
  Match,
} from '@common/models/match'
import type { SessionWithSignups } from '@common/models/session'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { isOngoing } from '@common/utils/date'
import { durationToInputList, inputListToMs } from '@common/utils/time'
import {
  useMemo,
  useState,
  type ComponentProps,
  type Dispatch,
  type SetStateAction,
  type SubmitEvent,
} from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'
import { DurationInput } from '../timeentries/TimeEntryInput'
import { Label } from '../ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../ui/select'
import MatchOdds from './MatchOdds'
import SwapSeatsButton from './SwapSeatsButton'

type MatchInputProps = {
  inputMatch: Partial<Match>
  onSubmitResponse?: (success: boolean) => void
  onSubmit?: (e: SubmitEvent<HTMLFormElement>) => void
  disabled?: boolean
} & ComponentProps<'form'>

export default function MatchInput({
  inputMatch,
  onSubmitResponse,
  onSubmit,
  disabled,
  className,
  ...rest
}: Readonly<MatchInputProps>) {
  const { socket } = useConnection()
  const { users, tracks, sessions } = useData()
  const location = useLocation()
  const paramId = getId(location.pathname)

  const currentOngoingSession = sessions?.find(s => isOngoing(s))

  const tournament = inputMatch.tournament
  const locked = disabled || !!tournament
  const isCreating = !inputMatch.id
  const initialUser1: UserInfo | null =
    users?.find(u => u.id === inputMatch.user1) ?? null
  const initialUser2: UserInfo | null =
    users?.find(u => u.id === inputMatch.user2) ?? null
  const isSelectableTrack = (t: Track) =>
    !t.deletedAt || (!isCreating && t.id === inputMatch.track)
  const initialTrack: Track | null = isCreating
    ? (tracks?.find(
        t => t.id === (inputMatch.track ?? paramId) && isSelectableTrack(t)
      ) ?? null)
    : (tracks?.find(t => t.id === inputMatch.track) ?? null)
  const initialSession: SessionWithSignups | null = isCreating
    ? (sessions?.find(u => u.id === inputMatch.session) ??
      currentOngoingSession ??
      sessions?.find(u => u.id === paramId) ??
      null)
    : (sessions?.find(u => u.id === inputMatch.session) ?? null)
  const initialWinner: string | null = inputMatch.winner ?? null
  const initialStatus: EntryStatus = inputMatch.status ?? 'planned'
  const initialStage: MatchStage | null = inputMatch.stage ?? null

  const [user1, setUser1] = useState(initialUser1)
  const [user2, setUser2] = useState(initialUser2)
  const [track, setTrack] = useState(initialTrack)

  const [session, setSession] = useState(initialSession)
  const [winner, setWinner] = useState(initialWinner)
  const [status, setStatus] = useState(initialStatus)
  const [stage, setStage] = useState(initialStage)
  const [comment, setComment] = useState(inputMatch.comment ?? '')
  const [user1Digits, setUser1Digits] = useState(
    durationToInputList(inputMatch.user1DurationMs)
  )
  const [user2Digits, setUser2Digits] = useState(
    durationToInputList(inputMatch.user2DurationMs)
  )
  const [user1ChugDigits, setUser1ChugDigits] = useState(
    durationToInputList(inputMatch.user1ChugDurationMs)
  )
  const [user2ChugDigits, setUser2ChugDigits] = useState(
    durationToInputList(inputMatch.user2ChugDurationMs)
  )
  const times = {
    user1DurationMs: digitsToMs(user1Digits),
    user2DurationMs: digitsToMs(user2Digits),
    user1ChugDurationMs: digitsToMs(user1ChugDigits),
    user2ChugDurationMs: digitsToMs(user2ChugDigits),
  }

  const request = useMemo(() => {
    if (isCreating && !track) return undefined

    return {
      user1: user1?.id ?? null,
      user2: user2?.id ?? null,
      track: track?.id,
      session: session?.id ?? null,
      winner: !winner || winner === 'none' ? null : winner,
      status: status,
      stage: stage ?? null,
      comment: comment.trim() === '' ? null : comment.trim(),
      user1DurationMs: digitsToMs(user1Digits),
      user2DurationMs: digitsToMs(user2Digits),
      user1ChugDurationMs: digitsToMs(user1ChugDigits),
      user2ChugDurationMs: digitsToMs(user2ChugDigits),
    } satisfies Omit<CreateMatchRequest | EditMatchRequest, 'type'> | undefined
  }, [
    isCreating,
    user1,
    user2,
    track,
    session,
    winner,
    status,
    stage,
    comment,
    user1Digits,
    user2Digits,
    user1ChugDigits,
    user2ChugDigits,
  ])

  function handleCreate(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!request) return toast.error(loc.no.match.toast.validationError)

    toast.promise(
      socket
        .emitWithAck('create_match', {
          type: 'CreateMatchRequest',
          ...request,
        })
        .then(r => {
          onSubmitResponse?.(r.success)
          if (!r.success) throw new Error(r.message)
        }),
      loc.no.match.toast.create
    )
  }

  function handleUpdate(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    const id = inputMatch.id
    if (!id) return

    toast.promise(
      socket
        .emitWithAck('edit_match', {
          type: 'EditMatchRequest',
          id,
          ...request,
        })
        .then(r => {
          onSubmitResponse?.(r.success)
          if (!r.success) throw new Error(r.message)
        }),
      loc.no.match.toast.update
    )
  }

  const canSwapSeats =
    !disabled && !!user1 && !!user2 && (isCreating || !hasUnsavedChanges())

  function hasUnsavedChanges() {
    return (
      user1?.id !== initialUser1?.id ||
      user2?.id !== initialUser2?.id ||
      track?.id !== initialTrack?.id ||
      session?.id !== initialSession?.id ||
      winner !== initialWinner ||
      status !== initialStatus ||
      stage !== initialStage ||
      comment !== (inputMatch.comment ?? '') ||
      times.user1DurationMs !== (inputMatch.user1DurationMs ?? null) ||
      times.user2DurationMs !== (inputMatch.user2DurationMs ?? null) ||
      times.user1ChugDurationMs !== (inputMatch.user1ChugDurationMs ?? null) ||
      times.user2ChugDurationMs !== (inputMatch.user2ChugDurationMs ?? null)
    )
  }

  function handleSwapSeats() {
    const id = inputMatch.id
    if (!id) {
      setUser1(user2)
      setUser2(user1)
      setUser1Digits(user2Digits)
      setUser2Digits(user1Digits)
      setUser1ChugDigits(user2ChugDigits)
      setUser2ChugDigits(user1ChugDigits)
      return
    }
    toast.promise(
      socket
        .emitWithAck('swap_match_seats', { type: 'SwapMatchSeatsRequest', id })
        .then(r => {
          if (!r.success) throw new Error(r.message)
        }),
      loc.no.match.toast.swap
    )
  }

  const odds =
    user1?.id === inputMatch.user1 && user2?.id === inputMatch.user2
      ? inputMatch.odds
      : null

  function handleSetWinner(userId: string) {
    if (!userId || userId === 'none') {
      setWinner('none')
      setStatus('planned')
      return
    }
    setWinner(userId)
    if (status !== 'cancelled' || !tournament) setStatus('completed')
  }

  function handleSetStatus(status: EntryStatus) {
    setStatus(status)
    if (status === 'planned' || (status === 'cancelled' && !tournament)) {
      setWinner('none')
    }
  }

  return (
    <form
      className={twMerge('flex flex-col gap-6', className)}
      onSubmit={onSubmit ?? (isCreating ? handleCreate : handleUpdate)}
      {...rest}>
      <div className='grid gap-4'>
        <div className='flex flex-col gap-2'>
          <SeatTimes
            seat='user1'
            digits={user1Digits}
            setDigits={setUser1Digits}
            chugDigits={user1ChugDigits}
            setChugDigits={setUser1ChugDigits}
            disabled={disabled}
          />
          {users && (
            <Combobox
              className='w-full'
              disabled={
                disabled ||
                (!!tournament && !tournament.editableSlots.includes('user1'))
              }
              selected={user1}
              setSelected={value => setUser1(value ?? null)}
              items={users.map(userToLookupItem)}
              CustomRow={UserRow}
              placeholder={
                tournament?.slot1 || loc.no.match.placeholder.selectUser1
              }
            />
          )}
          {!isCreating && (
            <MatchOdds odds={odds?.user1} className='mt-1 px-1' />
          )}
        </div>

        <div className='flex items-center justify-center gap-2'>
          <h1 className='font-kh-interface text-2xl font-bold'>
            {loc.no.match.vs}
          </h1>
          {canSwapSeats && <SwapSeatsButton onClick={handleSwapSeats} />}
        </div>

        <div className='flex flex-col gap-2'>
          {users && (
            <Combobox
              className='w-full'
              disabled={
                disabled ||
                (!!tournament && !tournament.editableSlots.includes('user2'))
              }
              selected={user2}
              setSelected={value => setUser2(value ?? null)}
              items={users.map(userToLookupItem)}
              CustomRow={UserRow}
              placeholder={
                tournament?.slot2 || loc.no.match.placeholder.selectUser2
              }
            />
          )}
          <SeatTimes
            seat='user2'
            digits={user2Digits}
            setDigits={setUser2Digits}
            chugDigits={user2ChugDigits}
            setChugDigits={setUser2ChugDigits}
            disabled={disabled}
          />
          {!isCreating && (
            <MatchOdds odds={odds?.user2} className='mt-1 px-1' />
          )}
        </div>
      </div>

      <div className='grid grid-cols-1 gap-2'>
        {tracks && (
          <Combobox
            className='w-full'
            required={isCreating}
            disabled={disabled || !!inputMatch.webhookCapture}
            selected={track}
            setSelected={value => setTrack(value ?? null)}
            items={tracks.filter(isSelectableTrack).map(trackToLookupItem)}
            CustomRow={TrackRow}
            placeholder={loc.no.match.placeholder.selectTrack}
          />
        )}
        {sessions && (
          <Combobox
            className='w-full'
            disabled={locked}
            selected={session}
            setSelected={value => setSession(value ?? null)}
            items={sessions.map(sessionToLookupItem)}
            CustomRow={SessionRow}
            placeholder={loc.no.match.placeholder.selectSession}
          />
        )}
      </div>

      <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
        <div className='flex flex-col gap-1'>
          <Label>{loc.no.match.form.stage}</Label>
          <div className='flex items-center gap-2'>
            <Select
              value={stage ?? undefined}
              onValueChange={v => setStage(v as MatchStage)}
              disabled={locked}>
              <SelectTrigger className='w-full'>
                <SelectValue placeholder={loc.no.match.placeholder.none} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Gruppespill</SelectLabel>
                  <SelectItem value='group'>
                    {loc.no.match.stage.group}
                  </SelectItem>
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>Sluttspill</SelectLabel>
                  {Object.entries(loc.no.match.stage)
                    .filter(
                      ([key]) => !key.includes('loser') && key !== 'group'
                    )
                    .map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                </SelectGroup>
                <SelectGroup>
                  <SelectLabel>Tapersluttspill</SelectLabel>
                  {Object.entries(loc.no.match.stage)
                    .filter(([key]) => key.includes('loser'))
                    .map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className='flex flex-col gap-1'>
          <Label>{loc.no.match.form.status}</Label>
          <Select
            value={status}
            onValueChange={handleSetStatus}
            disabled={disabled || (!!tournament && (!user1 || !user2))}>
            <SelectTrigger className='w-full'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(loc.no.common.status).map(([key, label]) => (
                <SelectItem key={key} value={key}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='flex flex-col gap-1'>
          <Label>{loc.no.match.form.winner}</Label>
          <Select
            value={winner ?? undefined}
            onValueChange={handleSetWinner}
            disabled={
              disabled ||
              (status !== 'completed' &&
                !(tournament && status === 'cancelled'))
            }>
            <SelectTrigger className='w-full'>
              <SelectValue placeholder={loc.no.match.placeholder.none} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='none'>
                {loc.no.match.placeholder.none}
              </SelectItem>
              {user1 && (
                <SelectItem value={user1.id}>{user1.firstName}</SelectItem>
              )}
              {user2 && (
                <SelectItem value={user2.id}>{user2.firstName}</SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>
      </div>

      <TextField
        id='comment'
        name={loc.no.match.form.comment}
        value={comment}
        onChange={e => setComment(e.target.value)}
        disabled={disabled}
      />
    </form>
  )
}

function digitsToMs(digits: string[]): number | null {
  const ms = inputListToMs(digits)
  return ms === 0 ? null : ms
}

function SeatTimes({
  seat,
  digits,
  setDigits,
  chugDigits,
  setChugDigits,
  disabled,
}: Readonly<{
  seat: 'user1' | 'user2'
  digits: string[]
  setDigits: Dispatch<SetStateAction<string[]>>
  chugDigits: string[]
  setChugDigits: Dispatch<SetStateAction<string[]>>
  disabled?: boolean
}>) {
  const fields = [
    { label: loc.no.match.duration, digits, setDigits },
    {
      label: loc.no.timeEntry.input.chug,
      digits: chugDigits,
      setDigits: setChugDigits,
    },
  ]
  return (
    <div className='flex flex-col gap-2'>
      {fields.map(field => (
        <div key={field.label} className='flex flex-col items-center gap-1'>
          <Label className='text-xs text-muted-foreground'>{field.label}</Label>
          <DurationInput
            small
            label={`${seat} ${field.label}`}
            digits={field.digits}
            setDigits={field.setDigits}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  )
}
