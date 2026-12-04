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
      <span className='text-xs text-muted-foreground uppercase'>{label}</span>
      <span className='font-f1-italic text-lg tabular-nums'>{children}</span>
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
        <span className='block truncate font-sans text-xs text-muted-foreground not-italic'>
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
    <div className='grid grid-cols-3 gap-4 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none'>
      <Stat label={loc.no.tracks.minimap.length}>
        {formatLength(metadata.lengthM)}
      </Stat>
      {laps > 1 && <Stat label={loc.no.tracks.minimap.laps}>{laps}</Stat>}
      <Stat label={loc.no.tracks.minimap.topSpeed}>
        {metadata.topSpeedKmh} km/t
      </Stat>
      <BestTime label={loc.no.tracks.minimap.bestTime} record={best} />
      {laps > 1 && (
        <BestTime label={loc.no.tracks.minimap.bestLap} record={bestLap} />
      )}
    </div>
  )
}
