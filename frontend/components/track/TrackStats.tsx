import { useData } from '@/contexts/DataContext'
import { formatLength } from '@/lib/minimap'
import loc from '@common/locale/locales'
import type { TimeRecord, TrackMetadata } from '@common/models/minimap'
import type { Track } from '@common/models/track'
import { getUserFullName } from '@common/models/user'
import { formatTime } from '@common/utils/time'
import type { ReactNode } from 'react'

type Record = { durationMs: number; user: string | null }

function Stat({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className='flex flex-col gap-0.5'>
      <span className='text-sm text-muted-foreground'>{label}</span>
      <span className='metric text-xl normal-case tabular-nums desktop:text-2xl'>
        {children}
      </span>
    </div>
  )
}

function BestTime({
  label,
  record,
}: Readonly<{ label: string; record: Record | null | undefined }>) {
  const { users } = useData()
  const user = users?.find(u => u.id === record?.user)
  return (
    <Stat label={label}>
      {record
        ? formatTime(record.durationMs, true)
        : loc.no.tracks.minimap.noTime}
      {record && (
        <span className='block truncate font-sans text-sm font-normal text-muted-foreground normal-case not-italic'>
          {user ? getUserFullName(user) : loc.no.match.unknownUser}
        </span>
      )}
    </Stat>
  )
}

type TrackStatsProps = {
  track: Track
  metadata: TrackMetadata
  bestLap: TimeRecord | null
}

export default function TrackStats({
  track,
  metadata,
  bestLap,
}: Readonly<TrackStatsProps>) {
  const { timeEntries, matches } = useData()
  const totals: Record[] = [
    ...(timeEntries ?? [])
      .filter(e => e.track === track.id && e.status === 'completed')
      .map(e => ({ durationMs: e.duration ?? 0, user: e.user })),
    ...(matches ?? [])
      .filter(m => m.track === track.id && m.status === 'completed')
      .flatMap(m => [
        { durationMs: m.user1DurationMs ?? 0, user: m.user1 },
        { durationMs: m.user2DurationMs ?? 0, user: m.user2 },
      ]),
  ].filter(time => time.durationMs > 0)
  const laps = track.totalLaps ?? 1
  const best = totals.reduce<Record | undefined>(
    (fastest, time) =>
      !fastest || time.durationMs < fastest.durationMs ? time : fastest,
    undefined
  )

  return (
    <div className='col-span-full grid grid-cols-2 gap-4 md:auto-cols-fr md:grid-flow-col md:grid-cols-none'>
      <BestTime label={loc.no.tracks.minimap.bestTime} record={best} />
      {laps > 1 && (
        <BestTime label={loc.no.tracks.minimap.bestLap} record={bestLap} />
      )}
      <Stat label={loc.no.tracks.minimap.topSpeed}>
        {metadata.topSpeedKmh} km/t
      </Stat>
      <Stat label={loc.no.tracks.minimap.length}>
        {formatLength(metadata.lengthM)}
      </Stat>
      {laps > 1 && <Stat label={loc.no.tracks.minimap.laps}>{laps}</Stat>}
    </div>
  )
}
