import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import type { TournamentDetails } from '@common/models/tournament'
import {
  firstPendingMatch,
  isInactiveFinalReset,
  stageName,
  tournamentEnabled,
} from '@common/utils/tournament'
import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import MatchList from '../match/MatchList'
import SegmentedProgress from '../SegmentedProgress'
import { Empty } from '../ui/empty'
import Podium from '../user/Podium'
import UserRow from '../user/UserRow'
import DeleteTournamentDialog from './DeleteTournamentDialog'
import TournamentFinish from './TournamentFinish'
import TournamentGroupPanel from './TournamentGroupPanel'
import TournamentPace from './TournamentPace'
import TournamentTieBreakerPanel from './TournamentTieBreakerPanel'

export default function TournamentPanel({
  details,
  children,
}: {
  details: TournamentDetails
  children?: ReactNode
}) {
  const isPreview = details.status === 'draft'
  const visibility = isPreview ? details.config.previewVisibility : 'visible'
  const showMatches = visibility === 'visible' || visibility === 'hide_tracks'
  const { users, activeEntryQueues } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'
  const awaitingSignups =
    details.notReadyReason === loc.no.tournament.awaitingSignups
  const workload = details.workloadSummary
  const matchesByStage = new Map<Match['stage'], Match[]>()
  const now = activeEntryQueues.get(details.config.session)?.now
  const featuredMatch =
    now?.kind === 'match'
      ? details.matches.find(match => match.id === now.entry.id)
      : undefined
  const allMatchesPlayed =
    details.progress.total > 0 &&
    details.progress.decided === details.progress.total
  const standings = details.standings.flatMap(row => {
    const user = users?.find(u => u.id === row.user)
    return user ? [{ user, rank: row.rank }] : []
  })
  const podium = standings.slice(0, 3)
  const rest = standings.slice(3)
  for (const match of details.matches) {
    const stageMatches = matchesByStage.get(match.stage) ?? []
    stageMatches.push(match)
    matchesByStage.set(match.stage, stageMatches)
  }

  return (
    <div className='flex min-w-0 flex-col gap-6'>
      {canEdit && !isPreview && (
        <header className='flex flex-col gap-2 rounded-sm border bg-background p-4'>
          <div className='flex items-center justify-between gap-2'>
            <h3>{loc.no.tournament.adminPanel}</h3>
            <DeleteTournamentDialog session={details.config.session} />
          </div>
          <p className='text-sm text-muted-foreground'>
            {workload.participants} {loc.no.session.participants.toLowerCase()}{' '}
            {workload.groups > 0 &&
              `· ${workload.groups} ${loc.no.tournament.groups.toLowerCase()}`}
          </p>

          {details.notReadyReason && !awaitingSignups && (
            <p role='status' className='text-muted-foreground'>
              {details.notReadyReason}
            </p>
          )}
          {details.cancelled && (
            <p role='status'>{loc.no.tournament.session}</p>
          )}
        </header>
      )}

      {isPreview && (!children || tournamentEnabled(details.config)) && (
        <header className='flex flex-col gap-2 rounded-sm border bg-background p-4'>
          <dl
            aria-label={loc.no.tournament.preview}
            aria-live='polite'
            className='grid grid-cols-2 gap-4 text-sm sm:grid-cols-4'>
            <div>
              <dt className='text-muted-foreground'>
                {loc.no.session.participants}
              </dt>
              <dd className='font-kh-interface text-lg tabular-nums'>
                {workload.participants}
              </dd>
            </div>
            <div>
              <dt className='text-muted-foreground'>{loc.no.match.title}</dt>
              <dd className='font-kh-interface text-lg tabular-nums'>
                {workload.matches}
              </dd>
            </div>
            <div>
              <dt className='text-muted-foreground'>
                {loc.no.tournament.roundsPerPlayer}
              </dt>
              <dd className='font-kh-interface text-lg tabular-nums'>
                {workload.matches ? workload.minMatches : '–'}
                {workload.minMatches !== workload.maxMatches &&
                  `–${workload.maxMatches}`}
              </dd>
            </div>
            <TournamentFinish session={details.config.session} />
          </dl>
        </header>
      )}

      {children}

      {details.completed && standings.length > 0 && (
        <section className='flex flex-col gap-4'>
          <Podium entries={podium} />
          {rest.length > 0 && (
            <div className='rounded-sm bg-background-secondary'>
              {rest.map(entry => (
                <UserRow
                  key={entry.user.id}
                  className='py-2.5'
                  item={entry.user}
                  rank={entry.rank}
                  highlight
                />
              ))}
            </div>
          )}
        </section>
      )}

      {visibility !== 'stats_only' && details.groups.length > 0 && (
        <section className='flex flex-col gap-1'>
          <div className='grid gap-4 sm:grid-cols-2'>
            {details.groups.map(group => (
              <TournamentGroupPanel
                key={group.id}
                group={group}
                advancementCount={details.config.advancementCount}
                href={
                  isPreview
                    ? undefined
                    : `/sessions/${details.config.session}/tournament/groups/${group.id}`
                }
              />
            ))}
          </div>
          <div className='flex items-center gap-2 rounded p-2'>
            <div className='size-2 rounded-full bg-primary' />
            <p className='w-full text-sm text-muted-foreground'>
              {loc.no.tournament.groupInfo(
                details.config.advancementCount,
                details.groups.length
              )}
            </p>
          </div>
        </section>
      )}

      {awaitingSignups && (
        <Empty
          role='status'
          className='border border-input text-sm text-muted-foreground'>
          {loc.no.tournament.awaitingSignups}
        </Empty>
      )}

      {!isPreview && <TournamentTieBreakerPanel details={details} />}

      {showMatches && details.matches.length > 0 && (
        <details
          open={!allMatchesPlayed}
          className='group/matches rounded-sm border bg-background p-2'>
          <summary className='flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden'>
            <h3>{loc.no.match.title}</h3>
            <ChevronDown
              aria-hidden
              className='size-4 shrink-0 transition-transform group-open/matches:rotate-180'
            />
          </summary>
          <div className='flex flex-col gap-2'>
            {!isPreview && <TournamentPace session={details.config.session} />}
            <SegmentedProgress
              className='px-2'
              segments={[
                {
                  label: loc.no.tournament.groupMatches,
                  value: details.progress.groupDecided,
                  total: details.progress.groupTotal,
                },
                {
                  label: loc.no.tournament.bracketMatches,
                  value:
                    details.progress.decided - details.progress.groupDecided,
                  total: details.progress.total - details.progress.groupTotal,
                },
              ].filter(segment => segment.total > 0)}
            />
            {Array.from(matchesByStage, ([stage, matches]) => {
              const activeMatches = matches.filter(
                match => !isInactiveFinalReset(match)
              )
              const played = activeMatches.filter(
                match =>
                  match.status === 'completed' || match.tournament?.awarded
              ).length
              const isActive = featuredMatch && matches.includes(featuredMatch)
              return (
                <details
                  key={stage ?? 'none'}
                  open={!!firstPendingMatch(matches) || isActive}
                  className='group/stage'>
                  <summary className='flex cursor-pointer list-none items-center gap-2 p-2 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden'>
                    <h4 className='mr-auto flex flex-wrap items-center gap-2'>
                      {stageName(stage) || loc.no.match.title}
                    </h4>
                    {isActive && (
                      <div className='size-2 animate-pulse rounded-full bg-primary' />
                    )}
                    <span className='text-xs tabular-nums'>
                      {played}/{activeMatches.length}{' '}
                      {loc.no.match.title.toLowerCase()}
                    </span>
                    <ChevronDown
                      aria-hidden
                      className='size-4 shrink-0 transition-transform group-open/stage:rotate-180'
                    />
                  </summary>
                  <MatchList
                    matches={matches}
                    hideTracks={visibility === 'hide_tracks'}
                  />
                </details>
              )
            })}
          </div>
        </details>
      )}
    </div>
  )
}
