import EntryHero from '@/components/entry/EntryHero'
import RaceView, { type RaceSeat } from '@/components/entry/RaceView'
import NowBadge from '@/components/now/NowBadge'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import loc from '@common/locale/locales'
import type { EntryKind } from '@common/models/activeEntry'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import { stageName } from '@common/utils/tournament'
import { Pencil, SearchX } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'

type Entry =
  { kind: 'match'; entry: Match } | { kind: 'timeEntry'; entry: TimeEntry }

function useEntry(kind: EntryKind, id: string | undefined): Entry | undefined {
  const { matches, timeEntries, tournaments } = useData()
  if (kind === 'match') {
    const entry =
      matches?.find(match => match.id === id) ??
      tournaments
        ?.flatMap(tournament => tournament.matches)
        .find(match => match.id === id)
    return entry && { kind, entry }
  }
  const entry =
    timeEntries?.find(timeEntry => timeEntry.id === id) ??
    tournaments
      ?.flatMap(tournament => tournament.tieBreakers)
      .find(timeEntry => timeEntry.id === id)
  return entry && { kind, entry }
}

export default function EntryPage({ kind }: Readonly<{ kind: EntryKind }>) {
  const { id } = useParams()
  const { isLoadingData } = useData()
  const found = useEntry(kind, id)
  const navigate = useNavigate()
  const location = useLocation()
  const fallback = useRef<string>(undefined)

  const goBack = () => {
    if (location.key === 'default') navigate(fallback.current ?? '/')
    else navigate(-1)
  }

  useEffect(() => {
    if (found) fallback.current = parentPath(found.entry)
  }, [found])

  if (isLoadingData)
    return (
      <main className='flex min-h-dvh items-center justify-center'>
        <Spinner className='size-6' />
      </main>
    )

  if (!found)
    return (
      <main className='flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center'>
        <SearchX className='size-10 text-primary' />
        <h2>{loc.no.entry.notFound}</h2>
        <p className='text-muted-foreground'>
          {loc.no.entry.notFoundDescription}
        </p>
        <Button variant='outline' onClick={goBack}>
          {loc.no.entry.back}
        </Button>
      </main>
    )

  return (
    <main>
      {found.kind === 'match' ? (
        <MatchView match={found.entry} onBack={goBack} />
      ) : (
        <TimeEntryView entry={found.entry} onBack={goBack} />
      )}
    </main>
  )
}

function parentPath(entry: Pick<TimeEntry, 'session' | 'track'>): string {
  if (entry.session) return `/sessions/${entry.session}`
  if (entry.track) return `/tracks/${entry.track}`
  return '/'
}

function StatusBadges({
  now,
  children,
}: Readonly<{
  now: ReturnType<ReturnType<typeof useActiveEntries>['getNow']>
  children?: ReactNode
}>) {
  return (
    <>
      {now && <NowBadge now={now} />}
      {children}
    </>
  )
}

function EditButton({ onClick }: Readonly<{ onClick: () => void }>) {
  return (
    <Button
      variant='ghost'
      size='icon'
      aria-label={loc.no.entry.edit}
      title={loc.no.entry.edit}
      className='rounded-full text-muted-foreground'
      onClick={onClick}>
      <Pencil />
    </Button>
  )
}

function TimeEntryView({
  entry,
  onBack,
}: Readonly<{ entry: TimeEntry; onBack: () => void }>) {
  const { users, tracks, sessions, tournaments } = useData()
  const { loggedInUser } = useAuth()
  const { open } = useTimeEntryInput()
  const now = useActiveEntries().getNow('timeEntry', entry.id)
  const user = users?.find(u => u.id === entry.user)
  const track = tracks?.find(t => t.id === entry.track) ?? null
  const session = sessions?.find(s => s.id === entry.session)
  const tournament = tournaments?.find(t => t.config.session === entry.session)
  const isModerator = loggedInUser?.role !== 'user'
  const isOwn = !entry.user || entry.user === loggedInUser?.id
  const canEdit =
    (isModerator || isOwn) &&
    !(entry.status === 'cancelled' && !isModerator) &&
    !(entry.tieBreaker && tournament?.cancelled)

  return (
    <EntryHero
      track={track}
      session={session}
      eyebrow={entry.tieBreaker ? loc.no.tournament.tieBreakers : undefined}
      live={entry.status === 'in_progress'}
      badges={<StatusBadges now={now} />}
      actions={canEdit && <EditButton onClick={() => open(entry, onBack)} />}
      onBack={onBack}>
      <RaceView
        track={track}
        status={entry.status}
        winner={null}
        showLine={!!entry.webhookCapture || entry.chugDurationMs !== null}
        seats={[
          {
            user,
            fallback: loc.no.match.unknownUser,
            driver: {
              user: entry.user,
              checkpoints: entry.checkpoints ?? [],
              durationMs: entry.duration,
              chugMs: entry.chugDurationMs,
            },
          },
        ]}
      />
    </EntryHero>
  )
}

function MatchView({
  match,
  onBack,
}: Readonly<{ match: Match; onBack: () => void }>) {
  const { users, tracks, sessions } = useData()
  const { loggedInUser } = useAuth()
  const { openMatch } = useTimeEntryInput()
  const now = useActiveEntries().getNow('match', match.id)
  const track = tracks?.find(t => t.id === match.track) ?? null
  const session = sessions?.find(s => s.id === match.session)
  const canEdit = loggedInUser?.role !== 'user' && !match.tournament?.readOnly
  const status = match.tournament?.awarded ? 'completed' : match.status
  const stage =
    match.tournament?.label ??
    (match.stage ? stageName(match.stage) : undefined)
  const seats: RaceSeat[] = [
    {
      user: users?.find(u => u.id === match.user1),
      fallback: match.tournament?.slot1 || loc.no.match.unknownUser,
      driver: {
        user: match.user1,
        checkpoints: match.user1Checkpoints ?? [],
        durationMs: match.user1DurationMs,
        chugMs: match.user1ChugDurationMs,
      },
    },
    {
      user: users?.find(u => u.id === match.user2),
      fallback: match.tournament?.slot2 || loc.no.match.unknownUser,
      driver: {
        user: match.user2,
        checkpoints: match.user2Checkpoints ?? [],
        durationMs: match.user2DurationMs,
        chugMs: match.user2ChugDurationMs,
      },
    },
  ]
  const winnerSeat = [match.user1, match.user2].findIndex(
    user => !!user && user === match.winner
  )

  return (
    <EntryHero
      track={track}
      session={session}
      eyebrow={stage}
      live={status === 'in_progress'}
      badges={
        <StatusBadges now={now}>
          {match.tournament?.awarded && (
            <Badge>{loc.no.tournament.awarded}</Badge>
          )}
        </StatusBadges>
      }
      actions={
        canEdit && <EditButton onClick={() => openMatch(match, onBack)} />
      }
      onBack={onBack}>
      <RaceView
        track={track}
        status={status}
        winner={winnerSeat >= 0 ? winnerSeat : null}
        showLine={
          !!match.webhookCapture ||
          match.user1ChugDurationMs !== null ||
          match.user2ChugDurationMs !== null
        }
        seats={seats}
      />
    </EntryHero>
  )
}
