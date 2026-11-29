import CheckpointSplits from '@/components/entry/CheckpointSplits'
import EntryHero, { FitText, HeroTime } from '@/components/entry/EntryHero'
import NowBadge from '@/components/now/NowBadge'
import { TrackRow } from '@/components/track/TrackRow'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import loc from '@common/locale/locales'
import type { EntryKind } from '@common/models/activeEntry'
import type { EntryStatus } from '@common/models/entry'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { DEFAULT_LOCALE, DEFAULT_ZONE } from '@common/utils/date'
import { formatTime } from '@common/utils/time'
import { stageName } from '@common/utils/tournament'
import { Pencil, SearchX, Trophy } from 'lucide-react'
import { DateTime } from 'luxon'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { twMerge } from 'tailwind-merge'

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
    else if (fallback.current) goBack()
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

function displayName(user: UserInfo | undefined, fallback?: string): string {
  if (!user) return fallback || loc.no.match.unknownUser
  return getUserFullName(user)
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
    <>
      <EntryHero
        eyebrow={
          entry.tieBreaker
            ? `${loc.no.entry.lapTime} · ${loc.no.tournament.tieBreakers}`
            : loc.no.entry.lapTime
        }
        track={track}
        sessionName={session?.name}
        badges={<StatusBadges now={now} />}
        actions={canEdit && <EditButton onClick={() => open(entry)} />}
        onBack={onBack}>
        <PlayerName user={user} max='20vh' ratio={118} />
        <HeroTime
          duration={entry.duration}
          status={entry.status}
          max='26vh'
          className='text-primary'
        />
      </EntryHero>

      <Details>
        <StatGrid>
          <Stat label={loc.no.entry.chug}>
            {chugLabel(entry.chugDurationMs)}
          </Stat>
          <Stat label={loc.no.entry.amount}>{entry.amount} L</Stat>
          <Stat label={loc.no.match.form.status}>
            {loc.no.common.status[entry.status]}
          </Stat>
          <Timestamps entry={entry} />
        </StatGrid>
        <Context track={track} session={session} comment={entry.comment} />
        <Section title={loc.no.entry.checkpoints}>
          {entry.webhookCapture ? (
            <CheckpointSplits
              players={[
                {
                  name: displayName(user),
                  checkpoints: entry.checkpoints ?? [],
                },
              ]}
            />
          ) : (
            <CheckpointSplits players={[]} />
          )}
        </Section>
      </Details>
    </>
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
  const user1 = users?.find(u => u.id === match.user1)
  const user2 = users?.find(u => u.id === match.user2)
  const track = tracks?.find(t => t.id === match.track) ?? null
  const session = sessions?.find(s => s.id === match.session)
  const canEdit = loggedInUser?.role !== 'user' && !match.tournament?.readOnly
  const isCompleted =
    match.status === 'completed' || !!match.tournament?.awarded
  const status = match.tournament?.awarded ? 'completed' : match.status
  const margin =
    match.user1DurationMs !== null && match.user2DurationMs !== null
      ? Math.abs(match.user1DurationMs - match.user2DurationMs)
      : null
  const stage =
    match.tournament?.label ??
    (match.stage ? stageName(match.stage) : loc.no.entry.match)
  const seats = [
    {
      user: user1,
      slot: match.tournament?.slot1,
      duration: match.user1DurationMs,
      checkpoints: match.user1Checkpoints,
      chug: match.user1ChugDurationMs,
    },
    {
      user: user2,
      slot: match.tournament?.slot2,
      duration: match.user2DurationMs,
      checkpoints: match.user2Checkpoints,
      chug: match.user2ChugDurationMs,
    },
  ]
  const winner = (user: UserInfo | undefined) =>
    !!user && !!match.winner && match.winner === user.id

  return (
    <>
      <EntryHero
        eyebrow={stage}
        track={track}
        sessionName={session?.name}
        badges={
          <StatusBadges now={now}>
            {match.tournament?.awarded && (
              <Badge>{loc.no.tournament.awarded}</Badge>
            )}
          </StatusBadges>
        }
        actions={canEdit && <EditButton onClick={() => openMatch(match)} />}
        onBack={onBack}>
        <div className='grid gap-[4vh] md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-[3vw]'>
          <MatchSeat
            {...seats[0]}
            status={status}
            isWinner={winner(seats[0].user)}
            isLoser={isCompleted && !winner(seats[0].user)}
            className='md:items-end md:text-right'
          />
          <span className='font-f1-italic self-center text-[min(10vh,4rem)] leading-none font-black text-primary md:text-[min(14vh,8rem)]'>
            {loc.no.match.vs}
          </span>
          <MatchSeat
            {...seats[1]}
            status={status}
            isWinner={winner(seats[1].user)}
            isLoser={isCompleted && !winner(seats[1].user)}
          />
        </div>
      </EntryHero>

      <Details>
        <StatGrid>
          <Stat label={loc.no.entry.margin}>
            {margin === null ? '—' : `+${formatTime(margin, true)}`}
          </Stat>
          {seats.map((seat, i) => (
            <Stat
              key={i}
              label={`${loc.no.entry.chug} · ${displayName(seat.user, seat.slot)}`}>
              {chugLabel(seat.chug)}
            </Stat>
          ))}
          <Stat label={loc.no.match.form.status}>
            {loc.no.common.status[status]}
          </Stat>
          <Timestamps entry={match} />
        </StatGrid>
        <Context track={track} session={session} comment={match.comment} />
        <Section title={loc.no.entry.checkpoints}>
          <CheckpointSplits
            players={
              match.webhookCapture
                ? seats.map(seat => ({
                    name: displayName(seat.user, seat.slot),
                    checkpoints: seat.checkpoints ?? [],
                  }))
                : []
            }
          />
        </Section>
      </Details>
    </>
  )
}

function MatchSeat({
  user,
  slot,
  duration,
  status,
  isWinner,
  isLoser,
  className,
}: Readonly<{
  user: UserInfo | undefined
  slot: string | undefined
  duration: number | null
  status: EntryStatus
  isWinner: boolean
  isLoser: boolean
  className?: string
}>) {
  const name = user
    ? (user.shortName ?? user.lastName ?? user.firstName)
    : slot || loc.no.match.unknownUser
  return (
    <div
      className={twMerge(
        'flex min-w-0 flex-col gap-[1vh] transition-opacity',
        isLoser && 'opacity-45',
        className
      )}>
      <span
        className={twMerge(
          'font-f1-bold flex min-h-6 items-center gap-2 truncate text-sm tracking-widest text-muted-foreground uppercase sm:text-lg',
          isWinner && 'text-primary'
        )}>
        {isWinner && <Trophy className='size-4 shrink-0 sm:size-5' />}
        {[user && getUserFullName(user), user && slot]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <FitText
        length={Math.max(name.length, 4)}
        max='22vh'
        ratio={118}
        className={twMerge(
          'font-f1-black uppercase',
          !user && 'text-muted-foreground'
        )}>
        {name}
      </FitText>
      <HeroTime
        duration={duration}
        status={status}
        max='13vh'
        className={twMerge(isWinner && 'text-primary')}
      />
    </div>
  )
}

function PlayerName({
  user,
  fallback,
  max,
  ratio,
}: Readonly<{
  user: UserInfo | undefined
  fallback?: string
  max: string
  ratio: number
}>) {
  if (!user)
    return (
      <FitText
        length={Math.max((fallback || loc.no.match.unknownUser).length, 6)}
        max={max}
        ratio={ratio}
        className='font-f1-black text-muted-foreground uppercase'>
        {fallback || loc.no.match.unknownUser}
      </FitText>
    )
  const first = user.lastName ? user.firstName : ''
  const last = user.lastName ?? user.firstName
  return (
    <FitText
      length={Math.max(first.length + last.length + 1, 6)}
      max={max}
      ratio={ratio}
      className='uppercase'>
      {first && <span className='font-f1 font-normal'>{first} </span>}
      <span className='font-f1-black'>{last}</span>
    </FitText>
  )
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
      variant='outline'
      className='rounded-full bg-background/40 backdrop-blur'
      onClick={onClick}>
      <Pencil />
      <span className='hidden sm:inline'>{loc.no.entry.edit}</span>
    </Button>
  )
}

function chugLabel(ms: number | null): string {
  return ms === null ? '—' : formatTime(ms, true)
}

function Details({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div
      id='details'
      className='mx-auto flex w-full max-w-5xl scroll-mt-4 flex-col gap-12 px-4 pt-12 pb-safe-or-24 sm:px-8'>
      {children}
    </div>
  )
}

function Section({
  title,
  children,
}: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className='flex flex-col gap-4'>
      <h2 className='flex items-center gap-3 text-2xl'>
        <span className='h-6 w-1.5 -skew-x-12 bg-primary' />
        {title}
      </h2>
      {children}
    </section>
  )
}

function StatGrid({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Section title={loc.no.entry.details}>
      <dl className='grid grid-cols-2 gap-3 md:grid-cols-3'>{children}</dl>
    </Section>
  )
}

function Stat({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className='flex min-w-0 flex-col gap-1 rounded-lg border bg-background-secondary/60 p-4'>
      <dt className='truncate text-xs tracking-widest text-muted-foreground uppercase'>
        {label}
      </dt>
      <dd className='font-f1-italic truncate text-base tabular-nums sm:text-xl'>
        {children}
      </dd>
    </div>
  )
}

function Timestamps({
  entry,
}: Readonly<{ entry: { createdAt: Date; updatedAt: Date | null } }>) {
  return (
    <>
      <Stat label={loc.no.entry.created}>{when(entry.createdAt)}</Stat>
      {entry.updatedAt && (
        <Stat label={loc.no.entry.updated}>{when(entry.updatedAt)}</Stat>
      )}
    </>
  )
}

function when(date: Date): string {
  return DateTime.fromJSDate(new Date(date), { zone: DEFAULT_ZONE })
    .setLocale(DEFAULT_LOCALE)
    .toFormat('dd.MM.yyyy HH:mm')
}

function Context({
  track,
  session,
  comment,
}: Readonly<{
  track: Parameters<typeof TrackRow>[0]['item']
  session: { id: string; name: string } | undefined
  comment: string | null
}>) {
  return (
    <div className='grid gap-3 md:grid-cols-2'>
      <div className='rounded-lg border bg-background-secondary/60'>
        <TrackRow item={track} className='h-full' />
      </div>
      {session && (
        <Link
          to={`/sessions/${session.id}`}
          className='flex flex-col justify-center gap-1 rounded-lg border bg-background-secondary/60 p-4 transition-colors hover:bg-foreground/5'>
          <span className='text-xs tracking-widest text-muted-foreground uppercase'>
            {loc.no.entry.session}
          </span>
          <span className='font-f1-bold truncate text-lg uppercase'>
            {session.name}
          </span>
        </Link>
      )}
      {comment && (
        <blockquote className='rounded-lg border-l-4 border-primary bg-background-secondary/60 p-4 whitespace-pre-wrap md:col-span-2'>
          {comment}
        </blockquote>
      )}
    </div>
  )
}
