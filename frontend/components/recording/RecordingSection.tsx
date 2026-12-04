import ConfirmationButton from '@/components/ConfirmationButton'
import TrackBadge from '@/components/track/TrackBadge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import type {
  Recording,
  RecordingHolder,
  RecordingTimes,
} from '@common/models/recording'
import type { TimeEntry } from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { formatTimeOnly } from '@common/utils/date'
import { formatTime } from '@common/utils/time'
import { ArrowLeft, Video } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'

type RecordingSectionProps =
  { kind: 'timeEntry'; entry: TimeEntry } | { kind: 'match'; entry: Match }

function userName(users: UserInfo[] | undefined, id: string | null) {
  const user = users?.find(u => u.id === id)
  return user ? (user.shortName ?? user.firstName) : loc.no.recording.unassigned
}

function holderLabel(
  holder: RecordingHolder | null,
  users: UserInfo[] | undefined
): string {
  if (!holder) return loc.no.recording.unattached
  const deleted = holder.entry.deletedAt ? ` (${loc.no.recording.deleted})` : ''
  if (holder.kind === 'timeEntry')
    return `${userName(users, holder.entry.user)}${deleted}`
  const players = `${userName(users, holder.entry.user1)} ${loc.no.match.vs} ${userName(users, holder.entry.user2)}`
  const label = holder.entry.tournament?.label
  return `${label ? `${label} · ` : ''}${players}${deleted}`
}

function timeLabel(times: RecordingTimes): string {
  const finish =
    times.finishDurationMs === null
      ? loc.no.recording.dnf
      : formatTime(times.finishDurationMs, true)
  const chug =
    times.chugDurationMs === null
      ? ''
      : ` (${loc.no.recording.chug} ${formatTime(times.chugDurationMs, true)})`
  return `${finish}${chug}`
}

function isOwned(holder: RecordingHolder): boolean {
  return holder.kind === 'match'
    ? !!holder.entry.tournament
    : holder.entry.tieBreaker
}

function sourceEffect(
  recording: Recording,
  targetHasRecording: boolean
): string | undefined {
  const { holder } = recording
  if (targetHasRecording)
    return holder
      ? loc.no.recording.preview.swap
      : loc.no.recording.preview.orphan
  if (!holder) return undefined
  if (holder.entry.deletedAt) return loc.no.recording.preview.deletedSource
  return isOwned(holder)
    ? loc.no.recording.preview.reset
    : loc.no.recording.preview.delete
}

function RecordingSummary({
  recording,
  className,
}: Readonly<{ recording: Recording; className?: string }>) {
  const { tracks, users } = useData()
  const track = tracks?.find(t => t.id === recording.track)
  return (
    <div
      className={twMerge('flex min-w-0 flex-col gap-1 text-left', className)}>
      <div className='flex items-center gap-2'>
        <span className='font-kh-interface text-lg tabular-nums'>
          <span className='text-primary'>#</span>
          {track ? getTrackName(track) : loc.no.recording.unknownTrack}
        </span>
        {track?.level && (
          <TrackBadge variant='outline' trackLevel={track.level} />
        )}
        <span className='ml-auto text-xs text-muted-foreground tabular-nums'>
          {formatTimeOnly(recording.createdAt)}
        </span>
      </div>
      <div className='flex flex-wrap gap-x-3 text-sm tabular-nums'>
        {recording.times.map((times, index) => (
          <span key={index}>{timeLabel(times)}</span>
        ))}
      </div>
      <div className='truncate text-xs text-muted-foreground'>
        {loc.no.recording.on}: {holderLabel(recording.holder, users)}
      </div>
    </div>
  )
}

export default function RecordingSection(
  props: Readonly<RecordingSectionProps>
) {
  const { kind, entry } = props
  const { socket } = useConnection()
  const { matches, timeEntries } = useData()
  const [recordings, setRecordings] = useState<Recording[]>()
  const [picking, setPicking] = useState(false)
  const [selected, setSelected] = useState<string>()
  const session = entry.session

  useEffect(() => {
    if (!session) return
    let active = true
    socket
      .emitWithAck('get_recordings', { type: 'RecordingsRequest', session })
      .then(r => {
        if (!active) return
        if (r.success) setRecordings(r.recordings)
        else toast.error(r.message)
      })
    return () => {
      active = false
    }
  }, [socket, session, matches, timeEntries])

  if (!session) return undefined

  const players = kind === 'timeEntry' ? 1 : 2
  const current = recordings?.find(r => r.id === entry.webhookCapture)
  const candidates =
    recordings?.filter(
      r => r.totalPlayers === players && r.id !== entry.webhookCapture
    ) ?? []
  const chosen = candidates.find(r => r.id === selected)

  function handleMove() {
    if (!chosen) return
    toast.promise(
      socket
        .emitWithAck('move_recording', {
          type: 'MoveRecordingRequest',
          recording: chosen.id,
          target: { kind, id: entry.id },
        })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          setSelected(undefined)
          setPicking(false)
        }),
      loc.no.recording.toast
    )
  }

  const effect = chosen && sourceEffect(chosen, !!entry.webhookCapture)

  return (
    <section className='flex flex-col gap-2 rounded-sm border p-3'>
      <div className='flex items-center gap-2'>
        <Video className='size-4 text-muted-foreground' />
        <h2 className='text-sm font-medium'>{loc.no.recording.title}</h2>
        {!picking && (
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='ml-auto'
            onClick={() => setPicking(true)}>
            {loc.no.recording.use}
          </Button>
        )}
      </div>

      {!picking &&
        (current ? (
          <RecordingSummary recording={current} />
        ) : (
          <p className='text-sm text-muted-foreground'>
            {entry.webhookCapture && !recordings ? (
              <Spinner />
            ) : (
              loc.no.recording.none
            )}
          </p>
        ))}

      {picking && !chosen && (
        <div className='flex flex-col gap-2'>
          <p className='text-sm text-muted-foreground'>
            {loc.no.recording.choose}
          </p>
          {!recordings && <Spinner />}
          {recordings && candidates.length === 0 && (
            <p className='text-sm text-muted-foreground'>
              {loc.no.recording.empty}
            </p>
          )}
          <div className='flex max-h-64 flex-col gap-1 overflow-y-auto'>
            {candidates.map(recording => (
              <button
                key={recording.id}
                type='button'
                className='rounded-sm border p-2 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'
                onClick={() => setSelected(recording.id)}>
                <RecordingSummary recording={recording} />
              </button>
            ))}
          </div>
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='self-start'
            onClick={() => setPicking(false)}>
            <ArrowLeft />
            {loc.no.recording.back}
          </Button>
        </div>
      )}

      {picking && chosen && (
        <div className='flex flex-col gap-2'>
          <RecordingSummary
            recording={chosen}
            className='rounded-sm border p-2'
          />
          <ul className='list-disc pl-5 text-sm text-muted-foreground'>
            <li>{loc.no.recording.preview.target}</li>
            {effect && <li>{effect}</li>}
            {kind === 'match' && <li>{loc.no.recording.preview.seats}</li>}
          </ul>
          <div className='flex justify-between gap-2'>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              onClick={() => setSelected(undefined)}>
              <ArrowLeft />
              {loc.no.recording.back}
            </Button>
            <ConfirmationButton type='button' size='sm' onClick={handleMove}>
              {loc.no.recording.move}
            </ConfirmationButton>
          </div>
        </div>
      )}
    </section>
  )
}
