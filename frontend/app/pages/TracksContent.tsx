import NoItems from '@/components/NoItems'
import { PageHeader } from '@/components/PageHeader'
import ImportTrackDialog from '@/components/track/ImportTrackDialog'
import { TrackRow } from '@/components/track/TrackRow'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { TimeEntry } from '@common/models/timeEntry'
import type { Track } from '@common/models/track'
import { twMerge } from 'tailwind-merge'

function mostPlayed(tracks: Track[], timeEntries: TimeEntry[]) {
  const plays = new Map<string, number>()
  for (const entry of timeEntries) {
    if (entry.deletedAt || !entry.track) continue
    plays.set(entry.track, (plays.get(entry.track) ?? 0) + 1)
  }
  return tracks
    .filter(track => plays.has(track.id))
    .toSorted((a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0))
    .slice(0, 5)
}

export default function TracksContent({ home }: Readonly<{ home?: boolean }>) {
  const { tracks, timeEntries, isLoadingData } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canImport = !home && isLoggedIn && loggedInUser.role !== 'user'

  const active = tracks?.filter(t => !t.deletedAt) ?? []
  const visible = home
    ? mostPlayed(active, timeEntries ?? [])
    : active.toSorted((a, b) =>
        a.name.localeCompare(b.name, 'nb', { numeric: true })
      )
  return (
    <div className={home ? 'section' : undefined}>
      <PageHeader
        title={loc.no.tracks.title}
        description={
          home ? loc.no.tracks.mostPlayedDescription : loc.no.tracks.description
        }
        to={home ? '/tracks' : undefined}>
        {canImport && <ImportTrackDialog />}
      </PageHeader>
      <div className={home ? '' : 'section'}>
        {!home && (
          <div className='toolbar mb-6'>
            <h2>Alle baner</h2>
            <span className='font-kh-interface text-sm text-muted-foreground uppercase'>
              {active.length} baner
            </span>
          </div>
        )}
        <div
          className={twMerge(
            'grid gap-2 md:grid-cols-2 desktop:gap-4',
            home && 'desktop:grid-cols-1 desktop:gap-2'
          )}>
          {isLoadingData ? (
            <>
              <Skeleton className='h-18' />
              <Skeleton className='h-18' />
            </>
          ) : (
            visible.map(track => (
              <TrackRow key={track.id} item={track} className='track-card' />
            ))
          )}
        </div>
        {!isLoadingData && !visible.length && <NoItems />}
      </div>
    </div>
  )
}
