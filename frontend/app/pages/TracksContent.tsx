import { PageHeader } from '@/components/PageHeader'
import { SeeMoreLink } from '@/components/SeeMoreLink'
import EnvironmentLogo from '@/components/track/EnvironmentLogo'
import ImportTrackDialog from '@/components/track/ImportTrackDialog'
import TrackCard from '@/components/track/TrackCard'
import { TrackRow } from '@/components/track/TrackRow'
import { Empty } from '@/components/ui/empty'
import { Item, ItemContent, ItemMedia } from '@/components/ui/item'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import type { TrackLevel } from '@backend/database/schema'
import loc from '@common/locale/locales'
import type { TimeEntry } from '@common/models/timeEntry'
import type { Game, Track } from '@common/models/track'
import { MapIcon } from '@heroicons/react/24/solid'
import type { ComponentProps } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

export type TracksContentProps = {
  showLink?: true
  limit?: number
} & ComponentProps<'div'>

type EnvironmentGroup = {
  key: string
  game: Game
  environment: string | null
  tracks: Track[]
}

const gameOrder: Game[] = ['turbo', 'next']

const environmentOrder: Record<Game, string[]> = {
  turbo: ['Canyon', 'Valley', 'Lagoon', 'Stadium'],
  next: ['Stadium', 'Red Island', 'Green Coast', 'Blue Bay', 'White Shore'],
}

const levelOrder: TrackLevel[] = [
  'white',
  'green',
  'blue',
  'red',
  'black',
  'custom',
]

function rank<T>(order: T[], value: T) {
  const index = order.indexOf(value)
  return index === -1 ? order.length : index
}

function compareTracks(a: Track, b: Track) {
  const byLevel =
    rank<TrackLevel | null>(levelOrder, a.level) -
    rank<TrackLevel | null>(levelOrder, b.level)
  return byLevel || a.name.localeCompare(b.name, 'nb', { numeric: true })
}

function compareGroups(a: EnvironmentGroup, b: EnvironmentGroup) {
  if (a.environment === null || b.environment === null)
    return Number(a.environment === null) - Number(b.environment === null)
  return (
    rank(gameOrder, a.game) - rank(gameOrder, b.game) ||
    rank(environmentOrder[a.game], a.environment) -
      rank(environmentOrder[b.game], b.environment) ||
    a.environment.localeCompare(b.environment, 'nb')
  )
}

function groupByEnvironment(tracks: Track[]): EnvironmentGroup[] {
  const groups = new Map<string, EnvironmentGroup>()
  for (const track of tracks) {
    const key = track.environment ? `${track.game}:${track.environment}` : ''
    const group = groups.get(key) ?? {
      key,
      game: track.game,
      environment: track.environment,
      tracks: [],
    }
    group.tracks.push(track)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map(group => ({ ...group, tracks: group.tracks.toSorted(compareTracks) }))
    .toSorted(compareGroups)
}

function mostPlayed(tracks: Track[], timeEntries: TimeEntry[], limit: number) {
  const plays = new Map<string, number>()
  for (const entry of timeEntries) {
    if (entry.deletedAt || !entry.track) continue
    plays.set(entry.track, (plays.get(entry.track) ?? 0) + 1)
  }
  return tracks
    .filter(track => plays.has(track.id))
    .toSorted((a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0))
    .slice(0, limit)
}

function EmptyTracks() {
  return (
    <Empty className='border border-input text-sm text-muted-foreground'>
      {loc.no.common.noItems}
    </Empty>
  )
}

function TrackRowList({ tracks }: Readonly<{ tracks: Track[] }>) {
  return (
    <div className='rounded-sm bg-background-secondary'>
      {tracks.map(track => (
        <TrackRow
          key={track.id}
          item={track}
          className='py-3 first:pt-4 last:pb-4'
        />
      ))}
    </div>
  )
}

function TrackCardList({ tracks }: Readonly<{ tracks: Track[] }>) {
  if (tracks.length === 0) return <EmptyTracks />
  return (
    <div className='flex flex-col gap-2'>
      {tracks.map(track => (
        <Link
          key={track.id}
          to={`/tracks/${track.id}`}
          className='group/card rounded-lg'>
          <TrackCard
            track={track}
            compact
            className='border transition-colors duration-300 group-hover/card:border-primary/70 group-focus-visible/card:border-primary/70'
          />
        </Link>
      ))}
    </div>
  )
}

function EnvironmentGroups({ tracks }: Readonly<{ tracks: Track[] }>) {
  if (tracks.length === 0) return <EmptyTracks />
  return groupByEnvironment(tracks).map(group => (
    <div key={group.key} className='flex flex-col'>
      <PageHeader
        title={group.environment ?? loc.no.tracks.otherEnvironment}
        icon={
          group.environment && (
            <EnvironmentLogo track={group} className='size-11' />
          )
        }
      />
      <TrackRowList tracks={group.tracks} />
    </div>
  ))
}

export function TracksContent({
  className,
  showLink,
  limit,
}: Readonly<TracksContentProps>) {
  const { tracks, timeEntries, isLoadingData } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canImport = !showLink && isLoggedIn && loggedInUser.role !== 'user'

  if (isLoadingData) {
    return (
      <div className={twMerge('flex flex-col', className)}>
        <Item>
          <ItemMedia>
            <Skeleton className='size-8 rounded-sm' />
          </ItemMedia>
          <ItemContent>
            <Skeleton className='h-6 w-24 rounded-sm' />
            <Skeleton className='h-4 w-64 rounded-sm' />
          </ItemContent>
        </Item>

        <div className='overflow-clip rounded-sm'>
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
          <Skeleton className='h-16 w-full divide-y divide-border rounded-none' />
        </div>
      </div>
    )
  }

  const activeTracks = tracks.filter(t => !t.deletedAt)

  return (
    <div className={twMerge('flex flex-col', className)}>
      <PageHeader
        title={loc.no.tracks.title}
        description={
          limit
            ? loc.no.tracks.mostPlayedDescription
            : loc.no.tracks.description
        }
        to={showLink ? '/tracks' : undefined}
        Icon={MapIcon}
      />

      {limit ? (
        <TrackCardList tracks={mostPlayed(activeTracks, timeEntries, limit)} />
      ) : (
        <EnvironmentGroups tracks={activeTracks} />
      )}

      {canImport && <ImportTrackDialog />}
      {showLink && <SeeMoreLink className='mt-2' to='/tracks' />}
    </div>
  )
}
