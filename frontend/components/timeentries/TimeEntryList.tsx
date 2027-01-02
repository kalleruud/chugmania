import { ViewMenu } from '@/components/timeentries/ViewMenu'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import { useView, type Filter, type View } from '@/hooks/useView'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import {
  getDrivingDuration,
  type LeaderboardEntryGap,
  type TimeEntry,
} from '@common/models/timeEntry'
import { getWinnerDuration, hasWinnerDuration } from '@common/utils/bests'
import { PlusIcon } from '@heroicons/react/24/solid'
import { Asterisk } from 'lucide-react'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import GroupedList from '../grouped-list/GroupedList'
import MatchCard from '../match/MatchCard'
import MatchRow from '../match/MatchRow'
import { PageSubheader } from '../PageHeader'
import { Button } from '../ui/button'
import { Empty } from '../ui/empty'
import { byMedal, hasMedalTimes } from './timeEntry.groupings'
import TimeEntryCard from './TimeEntryCard'
import TimeEntryRow, { Marker } from './TimeEntryRow'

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

    if (aDuration || bDuration)
      return (aDuration || Infinity) - (bDuration || Infinity)
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  })
}

function filterEntries<T extends TimeEntry>(
  entries: T[],
  filter: Filter,
  durationOf: DurationOf
): T[] {
  if (filter === 'all') return sortEntries(entries, durationOf)
  const byUser = new Map<string, T>()
  const pending: T[] = []
  for (const entry of entries) {
    if (entry.status !== 'completed') {
      pending.push(entry)
      continue
    }
    const key = entry.user ?? entry.id
    const previous = byUser.get(key)
    if (
      !previous ||
      (filter === 'latest'
        ? entry.createdAt > previous.createdAt
        : (durationOf(entry) || Infinity) < (durationOf(previous) || Infinity))
    )
      byUser.set(key, entry)
  }
  return sortEntries([...byUser.values(), ...pending], durationOf)
}

function getGap(
  entries: TimeEntry[],
  index: number,
  durationOf: DurationOf
): LeaderboardEntryGap | undefined {
  const entry = entries[index]
  const duration = durationOf(entry)
  if (entry.status !== 'completed' || !duration) return undefined
  const leader = durationOf(entries[0])
  const previous = index > 0 ? durationOf(entries[index - 1]) : null
  return {
    position: index + 1,
    leader: leader ? duration - leader : undefined,
    previous: previous ? duration - previous : undefined,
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

function TimeEntryListItem({
  item,
  ...props
}: ComponentProps<typeof TimeEntryRow> & { item: ListEntry }) {
  const { getNow } = useActiveEntries()
  const { match } = item
  if (getNow(match ? 'match' : 'timeEntry', item.id)) {
    const live = {
      onClick: props.onClick,
      hideTrack: true,
      className: 'rounded-none px-4 py-3',
    }
    return match ? (
      <MatchCard item={match} {...live} />
    ) : (
      <TimeEntryCard item={item} drivingTime={props.drivingTime} {...live} />
    )
  }
  return match ? (
    <MatchRow item={match} {...props} />
  ) : (
    <TimeEntryRow item={item} required={item.required} {...props} />
  )
}

export type TimeEntryListProps = {
  track?: string
  session?: string
  entries: (TimeEntry & { required?: boolean })[]
  matches?: Match[]
  view?: View
  tieBreakers?: boolean
}

export function TimeEntryList({
  track,
  session,
  entries,
  matches,
  view,
  tieBreakers = false,
}: Readonly<TimeEntryListProps>) {
  const { isLoggedIn, loggedInUser } = useAuth()
  const { tracks } = useData()
  const [showAll, setShowAll] = useState(false)
  const [localView, setView] = useView(tieBreakers ? 'all' : 'best')
  const {
    gap: gapType,
    filter: filterType,
    driving: drivingTime,
  } = view ?? localView
  const { open, openMatch } = useTimeEntryInput()
  const openBroadcast = useOpenMatchBroadcast()

  const canCreateMatch =
    matches !== undefined && isLoggedIn && loggedInUser.role !== 'user'
  const durationOf = drivingTime ? getDrivingDuration : totalDuration
  const allEntries: ListEntry[] = [
    ...entries,
    ...(matches ?? []).filter(hasWinnerDuration).map(matchToEntry),
  ]
  const untimedMatches: ListEntry[] = (matches ?? [])
    .filter(match => (session || !match.session) && !hasWinnerDuration(match))
    .map(matchToEntry)
  const filteredEntries = filterEntries(
    drivingTime
      ? allEntries.filter(e => e.chugDurationMs !== null)
      : allEntries,
    filterType,
    durationOf
  )
  const gaps = new Map(
    filteredEntries.map((entry, i) => [
      entry,
      getGap(filteredEntries, i, durationOf),
    ])
  )
  const trackInfo = tracks?.find(t => t.id === track)
  const listStyle = view ? 'gap-0 divide-y border-t' : 'panel gap-0 divide-y'
  const grouping =
    !view && trackInfo && hasMedalTimes(trackInfo)
      ? byMedal(trackInfo, durationOf)
      : undefined

  function openEntry(entry: ListEntry) {
    if (entry.match) openBroadcast(entry.match)
    else open(entry)
  }

  function createButton(
    label: string,
    onClick: () => void,
    variant: 'ghost' | 'outline' = 'ghost'
  ) {
    return (
      <Button
        variant={variant}
        size='sm'
        className='w-fit text-muted-foreground'
        onClick={onClick}>
        <PlusIcon data-icon='inline-start' />
        {label}
      </Button>
    )
  }
  const star = <Asterisk className='size-4' />
  function legend(title: string, symbol: ReactNode, color?: string) {
    return (
      <div className='flex items-center gap-2'>
        <Marker className={color} show symbol={symbol} />
        <p className='line-clamp-1 truncate text-muted-foreground'>{title}</p>
      </div>
    )
  }
  const newRun = () => open({ track, session })
  if (allEntries.length === 0 && untimedMatches.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {createButton('Ny kjøring', newRun, 'outline')}
      </Empty>
    )
  }

  return (
    <div className={twMerge('flex flex-col', !view && 'gap-2')}>
      {allEntries.length > 0 && (
        <>
          {!view && !tieBreakers && (
            <div className='toolbar mb-3'>
              <h2>Rundetider</h2>
              <ViewMenu view={localView} onChange={setView} />
            </div>
          )}
          <GroupedList
            items={filteredEntries}
            Row={TimeEntryListItem}
            getKey={entry => entry.id}
            grouping={grouping}
            paired={!!grouping}
            splitColumns={tieBreakers}
            totalLimit={session ? 6 : undefined}
            itemsClassName={
              tieBreakers
                ? twMerge(
                    'gap-0 border-t desktop:grid desktop:grid-flow-col desktop:grid-cols-2 desktop:gap-x-4 [&>*]:border-b',
                    !showAll && 'max-md:[&>:nth-child(n+6)]:hidden'
                  )
                : listStyle
            }
            rowProps={entry => ({
              item: entry,
              gap: gaps.get(entry),
              drivingTime,
              onClick: () => openEntry(entry),
              className: 'px-3 py-3 min-h-12 gap-2 desktop:gap-3',
              gapType,
            })}
          />
          {tieBreakers && filteredEntries.length > 5 && (
            <Button
              type='button'
              variant='outline'
              aria-expanded={showAll}
              size='sm'
              className='w-fit md:hidden'
              onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Vis færre' : `Vis alle ${filteredEntries.length}`}
            </Button>
          )}
        </>
      )}

      {untimedMatches.length > 0 && (
        <section>
          <PageSubheader
            title={loc.no.match.untimed}
            description={String(untimedMatches.length)}
            className='items-center border-t px-3 py-2 font-kh-interface'
          />
          <GroupedList
            items={untimedMatches}
            Row={TimeEntryListItem}
            getKey={entry => entry.id}
            itemsClassName={listStyle}
            rowProps={entry => ({
              item: entry,
              onClick: () => openEntry(entry),
              className: 'px-3 py-3 min-h-12 gap-2 desktop:gap-3',
            })}
          />
        </section>
      )}

      <div
        className={twMerge(
          'flex flex-wrap items-center gap-x-4 gap-y-2 px-3 pb-2 empty:hidden',
          view && 'pt-2'
        )}>
        {!view && !tieBreakers && isLoggedIn && (
          <div className='mr-auto flex'>
            {createButton('Ny kjøring', newRun)}
            {canCreateMatch &&
              createButton(loc.no.match.new, () =>
                openMatch({ track, session })
              )}
          </div>
        )}
        {[...filteredEntries, ...untimedMatches].some(e => e.comment) &&
          legend(loc.no.match.form.comment, star)}
        {entries.some(e => e.tieBreaker) &&
          legend(loc.no.tournament.tieBreakers, star, 'text-maybe')}
        {entries.some(e => e.required) &&
          legend(loc.no.tournament.requiredTieBreaker, '!')}
      </div>
    </div>
  )
}
