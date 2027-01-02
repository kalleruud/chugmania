import { Card } from '@/components/ui/card'
import type { Track } from '@common/models/track'
import {
  TimeEntryList,
  type TimeEntryListProps,
} from '../timeentries/TimeEntryList'
import { TrackRow } from './TrackRow'

export default function TrackLeaderboard({
  tracks,
  entries,
  matches,
  view,
  session,
}: Readonly<
  { tracks: Track[] } & Pick<
    TimeEntryListProps,
    'entries' | 'matches' | 'view' | 'session'
  >
>) {
  const rows = session ? [...tracks, null] : tracks
  return (
    <div className='pair only:desktop:grid-cols-1'>
      {rows.map(track => {
        const id = track?.id ?? null
        const laps = entries.filter(e => e.track === id)
        const games = matches?.filter(m => m.track === id)
        if (!laps.length && !games?.length) return null
        return (
          <Card key={id ?? 'missing'} className='panel flex flex-col'>
            <TrackRow item={track} />
            <TimeEntryList
              track={track?.id}
              view={view}
              session={session}
              entries={laps}
              matches={games}
            />
          </Card>
        )
      })}
    </div>
  )
}
