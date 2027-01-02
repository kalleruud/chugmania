import ConfirmationButton from '@/components/ConfirmationButton'
import TrackMinimapIcon from '@/components/track/TrackMinimapIcon'
import { Button } from '@/components/ui/button'
import { DialogFooter, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { useTrackImage } from '@/hooks/useTrackImage'
import {
  getId,
  sessionToLookupItem,
  trackToLookupItem,
  userToLookupItem,
} from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import type { Match, MatchStage } from '@common/models/match'
import type { ErrorResponse, SuccessResponse } from '@common/models/socket.io'
import type { TimeEntry } from '@common/models/timeEntry'
import { getTrackName, type Track } from '@common/models/track'
import { getUserFullName } from '@common/models/user'
import { isOngoing } from '@common/utils/date'
import {
  durationToInputList,
  formatTime,
  inputListToMs,
} from '@common/utils/time'
import { stageName } from '@common/utils/tournament'
import {
  Beer,
  Calendar,
  Check,
  ChevronDown,
  CircleX,
  Clock,
  MessageSquare,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react'
import { useState, type ReactNode, type SubmitEvent } from 'react'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { DurationInput } from './DurationInput'
import RunSelector from './RunSelector'

function TrackThumbnail({ track }: { track: Track }) {
  const { imageUrl, onError } = useTrackImage(track)
  return imageUrl ? (
    <img
      className='h-8 w-14 shrink-0 rounded-sm object-cover'
      src={imageUrl}
      onError={onError}
      alt=''
      loading='lazy'
    />
  ) : (
    <TrackMinimapIcon track={track} className='h-8 w-14' />
  )
}
function seat(
  user?: string | null,
  time?: number | null,
  chug?: number | null
) {
  return {
    user: user ?? null,
    digits: durationToInputList(time),
    chug: chug == null ? null : durationToInputList(chug),
  }
}
type Seat = ReturnType<typeof seat>
function Player({
  value,
  update,
  locked,
  dnf,
  disabled,
  placeholder,
  resetting,
  children,
}: Readonly<{
  value: Seat
  update: (value: Seat) => void
  locked: boolean
  dnf?: boolean
  disabled: boolean
  resetting: boolean
  placeholder?: string
  children?: ReactNode
}>) {
  const { users } = useData()
  const player = users?.find(u => u.id === value.user)
  const code =
    player?.shortName ?? player?.firstName ?? (placeholder || 'Velg spiller')
  return (
    <Field className='min-w-0 flex-1 gap-3'>
      <div className='flex min-w-0 items-center justify-between gap-2'>
        <RunSelector
          label='Søk etter navn eller kode'
          items={(users ?? []).map(userToLookupItem)}
          value={value.user}
          onChange={u => update({ ...value, user: u?.id ?? null })}
          disabled={locked}
          optional>
          <strong className='truncate font-f1 text-xl'>{code}</strong>
          {player?.shortName && (
            <span className='truncate'>{getUserFullName(player)}</span>
          )}
        </RunSelector>
        {!value.chug && !disabled && !resetting && (
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='text-muted-foreground'
            onClick={() =>
              update({ ...value, chug: durationToInputList(null) })
            }>
            <Beer data-icon='inline-start' />
            Chuggetid
          </Button>
        )}
        {children}
      </div>
      <DurationInput
        label={code}
        disabled={disabled || dnf || resetting}
        digits={value.digits}
        setDigits={digits => update({ ...value, digits })}
      />
      {!resetting && value.chug && (
        <>
          <div className='flex items-center gap-2'>
            <Beer className='size-4' />
            Chuggetid
            {!disabled && (
              <Button
                className='ml-auto'
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label='Fjern chuggetid'
                onClick={() =>
                  update({
                    ...value,
                    chug: null,
                  })
                }>
                <X data-icon='inline-start' />
              </Button>
            )}
          </div>
          <DurationInput
            small
            label={code + ' chuggetid'}
            disabled={disabled}
            digits={value.chug}
            setDigits={chug => update({ ...value, chug })}
          />
        </>
      )}
    </Field>
  )
}

type Props = {
  lap?: Partial<TimeEntry>
  match?: Partial<Match>
  disabled: boolean
  pending: boolean
  setPending: (value: boolean) => void
  close: () => void
}

export default function TimeEntryInput({
  lap,
  match,
  disabled,
  pending,
  setPending,
  close,
}: Readonly<Props>) {
  const { loggedInUser } = useAuth()
  const { socket, isConnected } = useConnection()
  const { tracks, sessions, users } = useData()
  const entry = match ?? lap ?? {}
  const param = getId(useLocation().pathname)
  const editing = !!entry.id
  const moderator = loggedInUser?.role !== 'user'
  const tournament = match?.tournament
  const canManageStatus =
    moderator ||
    (!lap?.tieBreaker &&
      (lap?.status === 'draft' || lap?.status === 'in_progress'))
  const [duel, setDuel] = useState(!!match)
  const [first, setFirst] = useState(() =>
    seat(
      match
        ? match.user1
        : (lap?.user ??
            (!editing && moderator
              ? users?.find(u => u.id === param)?.id
              : undefined) ??
            (editing && moderator ? null : loggedInUser?.id)),
      match?.user1DurationMs ?? lap?.duration,
      match?.user1ChugDurationMs ?? lap?.chugDurationMs
    )
  )
  const [second, setSecond] = useState(() =>
    seat(match?.user2, match?.user2DurationMs, match?.user2ChugDurationMs)
  )
  const available =
    tracks?.filter(t => !t.deletedAt || t.id === entry.track) ?? []
  const [trackId, setTrack] = useState(
    entry.track ??
      ((!editing && available.find(t => t.id === param)?.id) || null)
  )
  const eligible = (sessions ?? []).filter(s => s.status !== 'cancelled')
  const [sessionId, setSession] = useState(() => {
    if (editing) return entry.session ?? null
    const requested = eligible.find(s => s.id === (entry.session ?? param))
    if (requested) return requested.id
    if (entry.session || sessions?.some(s => s.id === param)) return null
    return eligible.find(isOngoing)?.id ?? null
  })
  const track = tracks?.find(t => t.id === trackId)
  const session = sessions?.find(s => s.id === sessionId)
  const { imageUrl, onError } = useTrackImage(track)
  const [comment, setComment] = useState(entry.comment || null)
  const [stage, setStage] = useState(match?.stage ?? null)
  const [pickedWinner, setWinner] = useState<string | null | undefined>(
    match?.status === 'completed' ? match.winner : (match?.winner ?? undefined)
  )
  const [status, setStatus] = useState<EntryStatus>(entry.status ?? 'planned')
  const [dnf, setDnf] = useState(
    !!lap && lap.status === 'completed' && !lap.duration
  )
  const [award, setAward] = useState<string | null>(null)
  const [cancel, setCancel] = useState(false)
  const [options, setOptions] = useState(false)
  const locked = disabled || !!lap?.tieBreaker
  const cancelled = status === 'cancelled' && !tournament?.awarded
  const resetting = !!entry.webhookCapture && status === 'planned'
  const time1 = inputListToMs(first.digits) || null
  const time2 = inputListToMs(second.digits) || null
  const faster = time1 && time2 && time1 !== time2
  const fastest = faster && time1 < time2 ? first : second
  const inferWinner =
    pickedWinner === undefined &&
    duel &&
    status === 'completed' &&
    !entry.webhookCapture &&
    faster
  const winner = inferWinner ? fastest.user : (pickedWinner ?? null)
  const participants = [first.user, duel ? second.user : null]
    .map(id => users?.find(u => u.id === id))
    .filter(user => user !== undefined)
  const winnerOptions = participants.map(u => (
    <NativeSelectOption key={u.id} value={u.id}>
      {u.shortName ? u.shortName + ' · ' : ''}
      {getUserFullName(u)}
    </NativeSelectOption>
  ))
  const leader = participants.find(u => u.id === fastest.user)
  const result =
    duel && status === 'completed' && faster && leader && leader.id === winner
  const common = {
    session: sessionId,
    track: trackId,
    status,
    comment: comment?.trim() || null,
  }
  const values = {
    ...common,
    user1: first.user,
    user2: second.user,
    user1DurationMs: time1,
    user2DurationMs: time2,
    user1ChugDurationMs: first.chug && (inputListToMs(first.chug) || null),
    user2ChugDurationMs: second.chug && (inputListToMs(second.chug) || null),
    stage,
    winner,
  }
  const [initial] = useState(values)
  const changes: Partial<typeof values> = Object.fromEntries(
    Object.entries(values).filter(
      ([key, v]) => v !== initial[key as keyof typeof values]
    )
  )
  const busy = pending || !isConnected
  function changeStatus(next: EntryStatus, failed = false) {
    setOptions(false)
    setStatus(next)
    setDnf(failed)
    if (next !== 'completed') setWinner(undefined)
    if (
      next === 'planned' ||
      failed ||
      (!duel && !lap?.webhookCapture && next !== 'completed')
    ) {
      setFirst({ ...first, digits: durationToInputList(null) })
      setSecond({ ...second, digits: durationToInputList(null) })
    }
  }
  function updatePlayer(value: Seat, side: 'first' | 'second') {
    const previous = side === 'first' ? first : second
    if (previous.user !== value.user && previous.user === pickedWinner)
      setWinner(undefined)
    if (
      inputListToMs(value.digits) &&
      (status === 'planned' || (!duel && !entry.webhookCapture))
    )
      setStatus('completed')
    if (side === 'first') setFirst(value)
    else setSecond(value)
  }
  async function request(
    action: () => Promise<SuccessResponse | ErrorResponse> | undefined,
    onSuccess?: () => void
  ) {
    if (disabled || busy) return
    setPending(true)
    try {
      socket.timeout(10_000)
      const response = await action()
      if (!response?.success)
        throw new Error(
          response?.message ?? loc.no.timeEntry.input.validationError
        )
      onSuccess?.()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || busy) return
    if (
      sessionId &&
      (!editing || sessionId !== entry.session) &&
      !eligible.some(s => s.id === sessionId)
    )
      return toast.error('Velg en aktiv session eller fjern valget.')
    if (
      !trackId &&
      (!editing || (match?.id && !sessionId && (match.track || match.session)))
    )
      return toast.error('Velg en bane.')
    if (!duel && !editing && !first.user) return toast.error('Velg en spiller.')
    if (!cancel && !duel && status === 'completed' && !time1 && !dnf)
      return toast.error('Registrer tid eller velg DNF.')
    const next = {
      ...common,
      duration: time1,
      user: first.user,
      chugDurationMs: values.user1ChugDurationMs,
    }
    if (!cancel && match?.id && !Object.keys(changes).length) return close()
    return request(
      () => {
        if (cancel) {
          if (!entry.id) return
          if (match)
            return socket.emitWithAck('edit_match', {
              id: entry.id,
              ...changes,
              status: 'cancelled',
              winner: tournament ? award : null,
            })
          else
            return socket.emitWithAck('edit_time_entry', {
              id: entry.id,
              status: 'cancelled',
              ...(!lap?.webhookCapture && {
                duration: null,
                chugDurationMs: values.user1ChugDurationMs,
              }),
            })
        } else if (duel) {
          if (match?.id)
            return socket.emitWithAck('edit_match', {
              id: match.id,
              ...changes,
            })
          else if (trackId)
            return socket.emitWithAck('create_match', {
              ...values,
              track: trackId,
            })
        } else if (lap?.id)
          return socket.emitWithAck('edit_time_entry', {
            ...next,
            id: lap.id,
          })
        else if (trackId && first.user)
          return socket.emitWithAck('post_time_entry', {
            ...next,
            track: trackId,
            user: first.user,
          })
      },
      () => {
        toast.success('Kjøringen er lagret.')
        close()
      }
    )
  }
  function remove() {
    const id = entry.id
    if (!id) return
    return request(
      () =>
        match
          ? socket.emitWithAck('delete_match', { id })
          : socket.emitWithAck('edit_time_entry', {
              id,
              deletedAt: new Date(),
            }),
      close
    )
  }
  function swap() {
    const id = match?.id
    if (!id) {
      setFirst(second)
      setSecond(first)
      return
    }
    return request(() => socket.emitWithAck('swap_match_seats', { id }))
  }
  const canChangeStatus =
    !disabled &&
    !cancel &&
    (!tournament || cancelled || (!!first.user && !!second.user))
  let submitLabel = 'Lagre resultat'
  if (cancel) submitLabel = 'Avlys kjøring'
  else if (resetting) submitLabel = 'Nullstill tider'
  else if (status === 'planned') submitLabel = 'Planlegg'
  else if (status !== 'completed') submitLabel = 'Lagre'
  let statusLabel: string = loc.no.common.status[status]
  if (dnf) statusLabel = 'DNF'
  else if (status === 'completed') statusLabel = 'Ferdig'
  return (
    <>
      <DialogTitle className='sr-only'>
        {editing ? 'Rediger kjøring' : 'Ny kjøring'}
      </DialogTitle>
      <form
        data-duel={duel}
        inert={pending}
        aria-busy={pending}
        onSubmit={submit}
        className='flex min-h-0 flex-col'>
        <div className='relative isolate grid shrink-0 grid-cols-1 gap-1 px-4 py-3 pr-14 md:px-5 md:pr-16'>
          {imageUrl && (
            <img
              alt=''
              src={imageUrl}
              onError={onError}
              className='absolute inset-y-0 right-0 -z-10 h-full w-3/5 [mask-image:linear-gradient(to_right,transparent,black)] object-cover opacity-70'
            />
          )}
          <RunSelector
            label='Søk etter session eller dato'
            disabled={locked || !!tournament || cancel || cancelled}
            value={sessionId}
            items={eligible.map(sessionToLookupItem)}
            optional
            onChange={s => setSession(s?.id ?? null)}>
            <Calendar />
            <span className='truncate'>{session?.name ?? 'Velg session'}</span>
          </RunSelector>
          <div className='flex items-center gap-2'>
            {track && <TrackMinimapIcon track={track} className='size-6' />}
            <span
              className='truncate font-kh-interface text-sm'
              title={track?.name}>
              #{track?.name ?? '–'}
            </span>
            <DropdownMenu open={options} onOpenChange={setOptions} modal>
              <DropdownMenuTrigger asChild>
                <Button
                  variant='ghost'
                  disabled={!canChangeStatus}
                  type='button'
                  className='run-status'>
                  {statusLabel}
                  {canChangeStatus && <ChevronDown className='size-4' />}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align='start'
                className='run-options w-64 p-2'>
                <DropdownMenuGroup>
                  {(!lap?.tieBreaker || moderator) && (
                    <DropdownMenuItem
                      data-current={status === 'planned'}
                      onSelect={() => changeStatus('planned')}>
                      <Calendar />
                      {entry.webhookCapture
                        ? 'Planlagt – nullstill tider'
                        : 'Planlagt'}
                      {status === 'planned' && (
                        <Check className='ml-auto text-ring' />
                      )}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => changeStatus('completed')}>
                    <Clock />
                    Registrer tid
                  </DropdownMenuItem>
                  {!duel && !lap?.tieBreaker && (
                    <DropdownMenuItem
                      onSelect={() => changeStatus('completed', true)}>
                      <CircleX />
                      DNF{' '}
                      <span className='ml-auto text-sm'>Fullførte ikke</span>
                    </DropdownMenuItem>
                  )}
                  {canManageStatus &&
                    !tournament &&
                    (['draft', 'in_progress'] as EntryStatus[]).map(s => (
                      <DropdownMenuItem
                        key={s}

                        onSelect={() => changeStatus(s)}>
                        {loc.no.common.status[s]}
                      </DropdownMenuItem>
                    ))}
                  {editing && canManageStatus && (!cancelled || tournament) && (
                    <DropdownMenuItem
                      variant='destructive'
                      className='border-t'

                      onSelect={() => {
                        setOptions(false)
                        setAward(null)
                        setCancel(true)
                      }}>
                      <X />
                      {cancelled ? 'Tildel seier' : 'Avlys kjøring'}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <RunSelector
            label='Søk etter bane eller nummer'
            prefix={item => <TrackThumbnail track={item} />}
            items={available.map(t => ({
              ...trackToLookupItem(t),
              label: getTrackName(t),
              sublabel: t.nickname ? '#' + t.name : null,
            }))}
            optional={!!match?.id && !!sessionId && !tournament}
            value={trackId}
            disabled={locked || !!entry.webhookCapture || cancel || cancelled}
            onChange={t => setTrack(t?.id ?? null)}>
            <span className='truncate font-f1 text-xl font-bold uppercase md:text-3xl'>
              {track ? getTrackName(track) : 'Velg bane'}
            </span>
          </RunSelector>
        </div>
        <FieldGroup className='min-h-0 gap-0 overflow-y-auto overscroll-contain p-4'>
          {cancel ? (
            <div className='grid gap-3'>
              <h3>Avlys kjøring?</h3>
              {participants.map(u => (
                <p key={u.id}>
                  <strong>{u.shortName}</strong> {getUserFullName(u)}
                </p>
              ))}
              {tournament && (
                <Field className='min-w-0 gap-1'>
                  <FieldLabel htmlFor='select-tildel'>Tildel seier</FieldLabel>
                  <NativeSelect
                    id='select-tildel'
                    value={award ?? ''}
                    onChange={e => setAward(e.target.value || null)}>
                    <NativeSelectOption value=''>Ingen</NativeSelectOption>
                    {winnerOptions}
                  </NativeSelect>
                </Field>
              )}
              <p className='text-muted-foreground'>
                {lap && !lap.webhookCapture && (lap.duration || time1)
                  ? 'Rundetiden slettes når du avlyser. Chuggetiden beholdes.'
                  : 'Du kan gjenopprette kjøringen senere.'}
              </p>
            </div>
          ) : (
            <>
              {cancelled && !disabled && (
                <p className='mb-3 text-sm text-muted-foreground'>
                  Velg ny status under «Avlyst» for å gjenopprette kjøringen.
                </p>
              )}
              <div className='flex flex-col gap-3 md:flex-row md:items-start'>
                <Player
                  value={first}
                  update={v => updatePlayer(v, 'first')}
                  locked={
                    locked ||
                    !moderator ||
                    (!!tournament &&
                      !tournament.editableSlots.includes('user1'))
                  }
                  resetting={resetting}
                  placeholder={tournament?.slot1}
                  disabled={disabled}
                  dnf={dnf}
                />
                {duel && (
                  <>
                    <span className='self-center font-f1 font-bold text-muted-foreground'>
                      VS
                    </span>
                    <Player
                      value={second}
                      update={v => updatePlayer(v, 'second')}
                      locked={
                        disabled ||
                        (!!tournament &&
                          !tournament.editableSlots.includes('user2'))
                      }
                      resetting={resetting}
                      placeholder={tournament?.slot2}
                      disabled={disabled}>
                      {!editing && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon-sm'
                          aria-label='Fjern motstander'
                          onClick={() => {
                            setDuel(false)
                            setSecond(seat())
                            setStage(null)
                            if (time1) setStatus('completed')
                            setWinner(undefined)
                          }}>
                          <X data-icon='inline-start' />
                        </Button>
                      )}
                    </Player>
                  </>
                )}
              </div>
              {duel && (
                <div className='mt-5 grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]'>
                  <Field className='min-w-0 gap-1'>
                    <FieldLabel htmlFor='select-niva'>Nivå</FieldLabel>
                    <NativeSelect
                      id='select-niva'
                      className='w-full'
                      value={stage ?? ''}
                      disabled={disabled || !!tournament}
                      onChange={e =>
                        setStage((e.target.value || null) as MatchStage | null)
                      }>
                      <NativeSelectOption value=''>Ingen</NativeSelectOption>
                      {stage?.startsWith('round_') && (
                        <NativeSelectOption value={stage}>
                          {stageName(stage)}
                        </NativeSelectOption>
                      )}
                      {Object.entries(loc.no.match.stage).map(([key, name]) => (
                        <NativeSelectOption key={key} value={key}>
                          {name}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field className='min-w-0 gap-1'>
                    <FieldLabel htmlFor='select-vinner'>Vinner</FieldLabel>
                    <NativeSelect
                      id='select-vinner'
                      className='w-full'
                      disabled={disabled}
                      value={winner ?? ''}
                      onChange={e => {
                        setWinner(e.target.value || null)
                        if (
                          !e.target.value &&
                          tournament &&
                          status === 'completed' &&
                          !entry.webhookCapture
                        )
                          setStatus('planned')
                        if (
                          e.target.value &&
                          !(status === 'cancelled' && tournament?.awarded)
                        )
                          setStatus('completed')
                      }}>
                      <NativeSelectOption
                        value=''
                        disabled={
                          !!tournament &&
                          !!entry.webhookCapture &&
                          status === 'completed'
                        }>
                        Ingen
                      </NativeSelectOption>
                      {winnerOptions}
                    </NativeSelect>
                  </Field>
                  {!disabled && (
                    <Button
                      type='button'
                      variant='outline'
                      disabled={
                        busy ||
                        !first.user ||
                        !second.user ||
                        (editing && !!Object.keys(changes).length)
                      }
                      onClick={swap}>
                      Bytt plass
                    </Button>
                  )}
                </div>
              )}
              {comment !== null && (
                <Field className='mt-4 gap-0'>
                  <div className='toolbar'>
                    <FieldLabel htmlFor='run-comment'>Kommentar</FieldLabel>
                    {!disabled && (
                      <Button
                        type='button'
                        aria-label='Fjern kommentar'
                        variant='ghost'
                        size='icon-sm'
                        onClick={() => {
                          setComment(null)
                        }}>
                        <X data-icon='inline-start' />
                      </Button>
                    )}
                  </div>
                  <Textarea
                    id='run-comment'
                    value={comment}
                    disabled={disabled}
                    onChange={e => setComment(e.target.value)}
                  />
                </Field>
              )}
            </>
          )}
        </FieldGroup>
        <DialogFooter className='items-center gap-2 p-4'>
          {!disabled && !cancel && (
            <>
              {!editing && !duel && moderator && (
                <Button
                  variant='outline'
                  type='button'
                  onClick={() => {
                    setDnf(false)
                    setDuel(true)
                  }}>
                  <UserPlus data-icon='inline-start' />
                  Motstander
                </Button>
              )}
              {comment === null && (
                <Button
                  variant='ghost'
                  type='button'
                  aria-label='Kommentar'
                  onClick={() => setComment('')}>
                  <MessageSquare data-icon='inline-start' />
                  <span className='max-md:hidden'>Kommentar</span>
                </Button>
              )}
              {result && (
                <span className='metric text-sm'>
                  {leader.shortName} −
                  {formatTime(Math.abs(time1 - time2), true)}
                </span>
              )}
            </>
          )}
          {editing &&
            !disabled &&
            !tournament &&
            !lap?.tieBreaker &&
            !cancel && (
              <ConfirmationButton
                type='button'
                variant='destructive'
                size='icon'
                aria-label='Slett'
                disabled={busy}
                onClick={remove}>
                <Trash2 data-icon='inline-start' />
              </ConfirmationButton>
            )}
          <Button
            className='ml-auto'
            type='button'
            variant='outline'
            disabled={pending}
            onClick={cancel ? () => setCancel(false) : close}>
            {cancel ? 'Behold' : disabled || cancelled ? 'Lukk' : 'Avbryt'}
          </Button>
          {!disabled && (
            <Button
              type='submit'
              variant={cancel || resetting ? 'destructive' : 'default'}
              disabled={busy}>
              {submitLabel}
            </Button>
          )}
        </DialogFooter>
      </form>
    </>
  )
}
