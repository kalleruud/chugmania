import { Card } from '@/components/ui/card'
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
    <Card className='gap-0 py-0'>
      <TrackRow item={track} />
      <TimeEntryList entries={details.tieBreakers} tieBreakers />
    </Card>
  )
}
