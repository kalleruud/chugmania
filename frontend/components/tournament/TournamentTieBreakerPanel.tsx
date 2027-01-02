import { useData } from '@/contexts/DataContext'
import type { TournamentDetails } from '@common/models/tournament'
import { TimeEntryList } from '../timeentries/TimeEntryList'
import { TrackRow } from '../track/TrackRow'

export default function TournamentTieBreakerPanel({
  details,
}: {
  details: TournamentDetails
}) {
  const { tracks } = useData()
  const track = tracks?.find(t => t.id === details.config.tieBreakerTrack)

  return (
    <div className='panel'>
      <TrackRow item={track} />
      <TimeEntryList entries={details.tieBreakers} tieBreakers />
    </div>
  )
}
