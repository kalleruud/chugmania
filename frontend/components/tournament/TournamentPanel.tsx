import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { TournamentDetails } from '@common/models/tournament'
import { ChevronDown } from 'lucide-react'
import MatchList from '../match/MatchList'
import SegmentedProgress from '../SegmentedProgress'
import { Empty } from '../ui/empty'
import Podium from '../user/Podium'
import UserRow from '../user/UserRow'
import DeleteTournamentDialog from './DeleteTournamentDialog'
import TournamentBracketPanel from './TournamentBracketPanel'
import TournamentFinish from './TournamentFinish'
import TournamentGroupPanel from './TournamentGroupPanel'
import TournamentPace from './TournamentPace'
import TournamentTieBreakerPanel from './TournamentTieBreakerPanel'

export default function TournamentPanel({
  details,
}: {
  details: TournamentDetails
}) {
  const isPreview = details.status === 'draft'
  const { users } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'
  const awaitingSignups =
    details.notReadyReason === loc.no.tournament.awaitingSignups
  const workload = details.workloadSummary
  const groupMatches = details.matches.filter(
    match => match.tournament?.bracket === 'group'
  )
  const standings = details.standings.flatMap(row => {
    const user = users?.find(u => u.id === row.user)
    return user ? [{ user, rank: row.rank }] : []
  })
  const podium = standings.slice(0, 3)
  const rest = standings.slice(3)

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
            · {workload.groups} {loc.no.tournament.groups.toLowerCase()}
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

      {isPreview && (
        <header className='flex flex-col gap-2 rounded-sm border bg-background p-4'>
          <dl className='grid grid-cols-2 gap-4 text-sm sm:grid-cols-4'>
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
                {workload.matches > 0
                  ? `${workload.minMatches}–${workload.maxMatches}`
                  : '–'}
              </dd>
            </div>
            <TournamentFinish session={details.config.session} />
          </dl>
        </header>
      )}

      {details.completed && (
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

      {details.groups.length > 0 && (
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
              {loc.no.tournament.groupInfo(details.config.advancementCount)}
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

      {!isPreview && <TournamentPace session={details.config.session} />}

      {groupMatches.length > 0 && (
        <details
          open={details.progress.groupDecided < details.progress.groupTotal}
          className='group/matches rounded-sm border bg-background p-2'>
          <summary className='flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden'>
            <h3>{loc.no.tournament.groupMatches}</h3>
            <ChevronDown
              aria-hidden
              className='size-4 shrink-0 transition-transform group-open/matches:rotate-180'
            />
          </summary>
          <div className='flex flex-col gap-2'>
            <SegmentedProgress
              className='px-2'
              segments={[
                {
                  label: loc.no.tournament.groupMatches,
                  value: details.progress.groupDecided,
                  total: details.progress.groupTotal,
                },
              ]}
            />
            <MatchList matches={groupMatches} managed trackSeparators />
          </div>
        </details>
      )}

      <TournamentBracketPanel details={details} />
    </div>
  )
}
