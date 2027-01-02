import { PageBreadcrumb } from '@/components/PageHeader'
import { TimeEntryList } from '@/components/timeentries/TimeEntryList'
import DeleteTrackButton from '@/components/track/DeleteTrackButton'
import TrackCard from '@/components/track/TrackCard'
import TrackLinks from '@/components/track/TrackLinks'
import TrackMedals from '@/components/track/TrackMedals'
import TrackMinimap from '@/components/track/TrackMinimap'
import TrackNicknameDialog from '@/components/track/TrackNicknameDialog'
import TrackSectors from '@/components/track/TrackSectors'
import TrackStats from '@/components/track/TrackStats'
import { PageSpinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTrackRecords } from '@/hooks/useTrackRecords'
import loc from '@common/locale/locales'
import { getTrackName } from '@common/models/track'
import { useParams } from 'react-router'

export default function TrackPage() {
  const { id } = useParams()
  const { timeEntries, tracks, matches, isLoadingData } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'
  const records = useTrackRecords(id ?? '')

  if (isLoadingData) {
    return <PageSpinner />
  }

  const track = tracks.find(t => t.id === id)
  if (!track) throw new Error(loc.no.error.messages.not_in_db(`tracks/${id}`))
  const filteredMatches = matches.filter(m => m.track === track.id)

  const entries = timeEntries.filter(te => track.id === te.track)

  return (
    <div>
      <PageBreadcrumb
        title={getTrackName(track)}
        parents={[{ to: '/tracks', title: loc.no.tracks.title }]}
      />

      <TrackCard track={track}>
        <TrackLinks track={track} />
        {canEdit && !track.deletedAt && (
          <>
            <TrackNicknameDialog track={track} />
            <DeleteTrackButton track={track} />
          </>
        )}
      </TrackCard>
      <div className='section grid items-center gap-6 desktop:grid-cols-[1.8fr_1fr]'>
        <div className='grid gap-6'>
          <TrackMedals track={track} />
          {track.metadata && (
            <TrackMinimap className='max-h-44' track={track} />
          )}
        </div>
        {track.metadata && (
          <>
            <TrackSectors
              route={track.metadata.route}
              sectors={records.sectors}
            />
            <TrackStats
              track={track}
              metadata={track.metadata}
              bestLap={records.bestLap}
            />
          </>
        )}
      </div>
      {!track.deletedAt && (
        <div className='section'>
          <TimeEntryList
            track={track.id}
            entries={entries}
            matches={filteredMatches}
          />
        </div>
      )}
    </div>
  )
}
