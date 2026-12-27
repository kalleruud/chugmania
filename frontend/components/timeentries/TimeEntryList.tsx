import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import {
  getDrivingDuration,
  type GapType,
  type LeaderboardEntryGap,
  type TimeEntry,
} from '@common/models/timeEntry'
import { getWinnerDuration, hasWinnerDuration } from '@common/utils/bests'
import { PlusIcon } from '@heroicons/react/24/solid'
import { Asterisk } from 'lucide-react'
import { useState, type ComponentProps } from 'react'
import GroupedList from '../grouped-list/GroupedList'
import type { Grouping } from '../grouped-list/grouping'
import MatchCard from '../match/MatchCard'
import MatchRow from '../match/MatchRow'
import { Button } from '../ui/button'
import { Empty } from '../ui/empty'
import { Label } from '../ui/label'
import { Switch } from '../ui/switch'
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group'
import { byMedal, hasMedalTimes } from './timeEntry.groupings'
import TimeEntryCard from './TimeEntryCard'
import TimeEntryRow, { Marker } from './TimeEntryRow'

type FilterType = 'all' | 'best' | 'latest'

type DurationOf = (entry: TimeEntry) => number | null

const totalDuration: DurationOf = entry => entry.duration

function sortEntries<T extends TimeEntry>(
  entries: T[],
  durationOf: DurationOf
): T[] {
  return entries.toSorted((a, b) => {
    const aDuration = durationOf(a)
    const bDuration = durationOf(b)

    if ((a.status === 'completed') !== (b.status === 'completed'))
      return a.status === 'completed' ? -1 : 1

    if ((a.status === 'cancelled') !== (b.status === 'cancelled'))
      return a.status === 'cancelled' ? 1 : -1

    // Entries with valid duration first, sorted by lowest duration
    if (aDuration && bDuration) {
      return aDuration - bDuration
    }
    // Entry with duration comes before null/0
    if (aDuration && !bDuration) {
      return -1
    }
    if (!aDuration && bDuration) {
      return 1
    }
    // Both null/0: sort by createdAt (oldest first)
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  })
}

function isBetterEntry<T extends TimeEntry>(
  current: T,
  existing: T,
  durationOf: DurationOf
): boolean {
  const currentDuration = durationOf(current)
  const existingDuration = durationOf(existing)
  if (!currentDuration) return false
  if (!existingDuration) return true
  return currentDuration < existingDuration
}

function getBestByUser<T extends TimeEntry>(
  entries: T[],
  durationOf: DurationOf
): T[] {
  const bestByUser = new Map<string, T>()
  for (const entry of entries) {
    const existing = bestByUser.get(entry.user ?? entry.id)
    if (!existing || isBetterEntry(entry, existing, durationOf)) {
      bestByUser.set(entry.user ?? entry.id, entry)
    }
  }
  return Array.from(bestByUser.values())
}

function getLatestByUser<T extends TimeEntry>(entries: T[]): T[] {
  const latestByUser = new Map<string, T>()
  for (const entry of entries) {
    const existing = latestByUser.get(entry.user ?? entry.id)
    if (!existing || entry.createdAt > existing.createdAt) {
      latestByUser.set(entry.user ?? entry.id, entry)
    }
  }
  return Array.from(latestByUser.values())
}

function filterEntries<T extends TimeEntry>(
  entries: T[],
  filterType: FilterType,
  durationOf: DurationOf
): T[] {
  let filtered = entries

  if (filterType === 'best') {
    filtered = [
      ...getBestByUser(
        entries.filter(entry => entry.status === 'completed'),
        durationOf
      ),
      ...entries.filter(entry => entry.status !== 'completed'),
    ]
  } else if (filterType === 'latest') {
    filtered = [
      ...getLatestByUser(entries.filter(entry => entry.status === 'completed')),
      ...entries.filter(entry => entry.status !== 'completed'),
    ]
  }

  return sortEntries(filtered, durationOf)
}

function getGap(
  i: number,
  entry: TimeEntry,
  compareEntry: TimeEntry | undefined,
  leader: TimeEntry | undefined,
  durationOf: DurationOf
): LeaderboardEntryGap | undefined {
  const duration = durationOf(entry)
  if (entry.status !== 'completed' || !duration) return undefined

  // For leader gap type, calculate gap to the leader (first entry)
  if (leader) {
    const leaderDuration = durationOf(leader)
    return {
      position: i,
      leader: leaderDuration ? duration - leaderDuration : undefined,
      previous: undefined,
    }
  }

  // For interval gap type, calculate gap to previous entry
  return {
    position: i,
    previous: compareEntry
      ? duration - (durationOf(compareEntry) ?? 0)
      : undefined,
  }
}

type ListEntry = TimeEntry & { required?: boolean; match?: Match }

function matchToEntry(match: Match): ListEntry {
  const winnerIsUser1 = match.winner === match.user1
  return {
    id: match.id,
    createdAt: match.createdAt,
    updatedAt: match.updatedAt,
    deletedAt: match.deletedAt,
    user: match.winner,
    track: match.track,
    session: match.session,
    webhookCapture: null,
    chugDurationMs: winnerIsUser1
      ? match.user1ChugDurationMs
      : match.user2ChugDurationMs,
    duration: getWinnerDuration(match, match.winner),
    status: match.status,
    tieBreaker: false,
    amount: 0.5,
    comment: match.comment,
    match,
  }
}

const byUntimed: Grouping<ListEntry> = {
  key: () => 'untimed',
  label: () => loc.no.match.untimed,
}

function TimeEntryListItem({
  item,
  ...props
}: ComponentProps<typeof TimeEntryRow> & { item: ListEntry }) {
  const { getNow } = useActiveEntries()
  const { match } = item
  if (match) {
    if (getNow('match', match.id))
      return (
        <MatchCard
          item={match}
          onClick={props.onClick}
          hideTrack
          className='rounded-none px-4 py-3'
        />
      )
    return (
      <MatchRow
        item={match}
        gap={props.gap}
        gapType={props.gapType}
        drivingTime={props.drivingTime}
        onClick={props.onClick}
        className={props.className}
        hideTrack
      />
    )
  }
  const isNow = !!getNow('timeEntry', item.id)
  if (!isNow) return <TimeEntryRow item={item} {...props} />
  return (
    <TimeEntryCard
      item={item}
      onClick={props.onClick}
      drivingTime={props.drivingTime}
      hideTrack
      className='rounded-none px-4 py-3'
    />
  )
}

export type TimeEntryListProps = {
  track?: string
  user?: string
  session?: string
  entries: (TimeEntry & { required?: boolean })[]
  matches?: Match[]
  filter?: FilterType
}

export function TimeEntryList({
  track,
  user,
  session,
  entries,
  matches,
  filter = 'best',
}: Readonly<TimeEntryListProps>) {
  const { isLoggedIn, loggedInUser } = useAuth()
  const { tracks } = useData()
  const [gapType, setGapType] = useState<GapType>('interval')
  const [filterType, setFilterType] = useState<FilterType>(filter)
  const [drivingTime, setDrivingTime] = useState(false)
  const { open, openMatch } = useTimeEntryInput()
  const openBroadcast = useOpenMatchBroadcast()

  const canCreateMatch =
    matches !== undefined && isLoggedIn && loggedInUser.role !== 'user'
  const durationOf = drivingTime ? getDrivingDuration : totalDuration
  const allEntries: ListEntry[] = [
    ...entries,
    ...(matches ?? []).filter(hasWinnerDuration).map(matchToEntry),
  ]
  const untimedMatches: ListEntry[] = session
    ? (matches ?? [])
        .filter(match => !hasWinnerDuration(match))
        .map(matchToEntry)
    : []
  const filteredEntries = filterEntries(
    drivingTime
      ? allEntries.filter(e => e.chugDurationMs !== null)
      : allEntries,
    filterType,
    durationOf
  )
  const trackInfo = tracks?.find(t => t.id === track)
  const grouping =
    trackInfo && hasMedalTimes(trackInfo)
      ? byMedal(trackInfo, durationOf)
      : undefined

  function openEntry(entry: ListEntry) {
    if (entry.match) openBroadcast(entry.match)
    else open(entry)
  }

  if (allEntries.length === 0 && untimedMatches.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        <Button
          variant='outline'
          size='sm'
          className='w-fit text-muted-foreground'
          onClick={() => open({ track, user, session })}>
          <PlusIcon />
          {loc.no.timeEntry.input.create.title}
        </Button>
      </Empty>
    )
  }

  return (
    <div className='flex flex-col gap-2'>
      {allEntries.length > 0 && (
        <>
          <div className='flex w-full flex-wrap items-center justify-between gap-2'>
            <ToggleGroup
              type='single'
              value={filterType}
              onValueChange={value => {
                if (value !== '') setFilterType(value as FilterType)
              }}
              variant='outline'
              size='sm'>
              <ToggleGroupItem value='all' aria-label='Show all entries'>
                All
              </ToggleGroupItem>
              <ToggleGroupItem
                value='best'
                aria-label='Show best entry per user'>
                Best
              </ToggleGroupItem>
              <ToggleGroupItem
                value='latest'
                aria-label='Show latest entry per user'>
                Latest
              </ToggleGroupItem>
            </ToggleGroup>

            <Label className='ml-auto'>
              {loc.no.timeEntry.drivingTime}
              <Switch checked={drivingTime} onCheckedChange={setDrivingTime} />
            </Label>

            <ToggleGroup
              type='single'
              value={gapType}
              onValueChange={value => {
                if (value !== '') setGapType(value as GapType)
              }}
              variant='outline'
              size='sm'>
              <ToggleGroupItem value='leader' aria-label='Gap to leader'>
                {loc.no.timeEntry.gap.leader}
              </ToggleGroupItem>
              <ToggleGroupItem value='interval' aria-label='Gap to previous'>
                {loc.no.timeEntry.gap.interval}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <GroupedList
            items={filteredEntries}
            Row={TimeEntryListItem}
            getKey={entry => entry.id}
            grouping={grouping}
            totalLimit={10}
            itemsClassName='gap-0 rounded-sm bg-background-secondary'
            rowProps={entry => {
              const i = filteredEntries.indexOf(entry)
              return {
                item: entry,
                required: entry.required === true,
                gap: getGap(
                  i + 1,
                  entry,
                  gapType === 'interval'
                    ? filteredEntries.at(i - 1)
                    : undefined,
                  gapType === 'leader' ? filteredEntries.at(0) : undefined,
                  durationOf
                ),
                drivingTime,
                onClick: () => openEntry(entry),
                className: 'px-4 py-3',
                gapType,
              }
            }}
          />
        </>
      )}

      {untimedMatches.length > 0 && (
        <GroupedList
          items={untimedMatches}
          Row={TimeEntryListItem}
          getKey={entry => entry.id}
          grouping={byUntimed}
          itemsClassName='gap-0 rounded-sm bg-background-secondary'
          rowProps={entry => ({
            item: entry,
            onClick: () => openEntry(entry),
            className: 'px-4 py-3',
          })}
        />
      )}

      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <div className='mr-auto flex'>
          {isLoggedIn && (
            <Button
              variant='ghost'
              size='sm'
              className='w-fit text-muted-foreground'
              onClick={() => open({ track, user, session })}>
              <PlusIcon />
              {loc.no.timeEntry.input.create.title}
            </Button>
          )}
          {canCreateMatch && (
            <Button
              variant='ghost'
              size='sm'
              className='w-fit text-muted-foreground'
              onClick={() => openMatch({ track, user1: user, session })}>
              <PlusIcon />
              {loc.no.match.new}
            </Button>
          )}
        </div>
        {[...filteredEntries, ...untimedMatches].some(e => e.comment) && (
          <div className='flex gap-1'>
            <Marker show Icon={Asterisk} />
            <p className='line-clamp-1 truncate text-muted-foreground'>
              {loc.no.match.form.comment}
            </p>
          </div>
        )}
        {entries.find(e => e.tieBreaker) && (
          <div className='flex gap-1'>
            <Marker className='text-yellow-500' show Icon={Asterisk} />
            <p className='line-clamp-1 truncate text-muted-foreground'>
              {loc.no.tournament.tieBreakers}
            </p>
          </div>
        )}
        {entries.find(e => e.required) && (
          <div className='flex gap-2'>
            <Marker show symbol='!' />
            <p className='line-clamp-1 truncate text-muted-foreground'>
              {loc.no.tournament.requiredTieBreaker}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
