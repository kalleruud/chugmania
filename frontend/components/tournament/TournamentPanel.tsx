import { AppDialogContent } from '@/components/AppDialog'
import { Card } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import loc from '@common/locale/locales'
import type { TournamentDetails } from '@common/models/tournament'
import { getUserFullName } from '@common/models/user'
import { tournamentEnabled } from '@common/utils/tournament'
import { Pencil } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import MatchList from '../match/MatchList'
import MatchRow from '../match/MatchRow'
import ActiveEntryPanel from '../now/ActiveEntryPanel'
import { Button } from '../ui/button'
import { Dialog, DialogTrigger } from '../ui/dialog'
import Podium from '../user/Podium'
import RatingChange from '../user/RatingChange'
import UserRow from '../user/UserRow'
import DeleteTournamentDialog from './DeleteTournamentDialog'
import TournamentBracket from './TournamentBracket'
import TournamentFinish from './TournamentFinish'
import TournamentGroupPanel from './TournamentGroupPanel'
import TournamentProgress from './TournamentProgress'
import TournamentTieBreakerPanel from './TournamentTieBreakerPanel'

function Section({
  title,
  count,
  children,
}: {
  title: string
  count: ReactNode
  children: ReactNode
}) {
  return (
    <section className='section grid grid-cols-1 gap-5'>
      <div className='toolbar'>
        <h2>{title}</h2>
        <div className='font-kh-interface text-muted-foreground'>{count}</div>
      </div>
      {children}
    </section>
  )
}
export default function TournamentPanel({
  details,
  children,
  editing = false,
}: {
  details: TournamentDetails
  children?: ReactNode
  editing?: boolean
}) {
  const { users, activeEntryQueues, sessions } = useData()
  const { loggedInUser } = useAuth()
  const [expanded, setExpanded] = useState(false)
  const [all, setAll] = useState(false)
  const open = useOpenMatchBroadcast()
  const { config, progress, workloadSummary: workload, groups } = details
  const draft = details.status === 'draft'
  const visibility = draft ? config.previewVisibility : 'visible'
  const showMatches = visibility === 'visible' || visibility === 'hide_tracks'
  const session = sessions?.find(s => s.id === config.session)
  const now = activeEntryQueues.get(config.session)?.now
  const live = !draft && !details.completed && now && session
  const standings = details.standings.flatMap(row => {
    const user = users?.find(u => u.id === row.user)
    return user
      ? [
          {
            user,
            rank: row.rank,
            detail: <RatingChange user={user.id} session={config.session} />,
          },
        ]
      : []
  })
  const winners = standings.filter(row => row.rank === 1).map(row => row.user)
  const podium = standings.filter(row => row.rank <= 3)
  const groupMatches = details.matches.filter(m => m.stage === 'group')
  const playoffs = details.matches.filter(m => m.stage !== 'group')
  const bracket = showMatches && playoffs.length > 0 && (
    <Section
      title='Sluttspill'
      count={`${progress.decided - progress.groupDecided}/${progress.total - progress.groupTotal}`}>
      <TournamentBracket
        matches={playoffs}
        draft={draft}
        active={now?.entry.id}
        hideTracks={visibility === 'hide_tracks'}
      />
    </Section>
  )
  const bracketFirst =
    !draft &&
    !details.completed &&
    progress.groupTotal === progress.groupDecided
  const canEdit = loggedInUser && loggedInUser.role !== 'user'
  const notice =
    details.notReadyReason || (details.cancelled && loc.no.tournament.session)
  const showEditor = expanded || editing
  return (
    <>
      <section className='section grid grid-cols-1 gap-4'>
        <div className='toolbar'>
          <h2>Turnering</h2>
          <div className='flex gap-2'>
            {children && (
              <Button
                variant='outline'
                size='sm'
                disabled={editing}
                aria-expanded={showEditor}
                onClick={() => setExpanded(!expanded)}>
                <Pencil data-icon='inline-start' />
                {showEditor ? 'Lukk' : 'Rediger'}
              </Button>
            )}
            {((!draft && canEdit) || (children && !editing)) && (
              <DeleteTournamentDialog
                session={config.session}
                isDraft={draft}
              />
            )}
          </div>
        </div>
        {showEditor && children}
        {notice && (
          <p role='status' className='text-muted-foreground'>
            {notice}
          </p>
        )}
        {live ? (
          <ActiveEntryPanel session={session} embedded />
        ) : (
          (!details.canConfigure || tournamentEnabled(config)) && (
            <Card className='grid grid-cols-1 gap-5 p-4 desktop:p-6'>
              <dl
                aria-live='polite'
                className='grid grid-cols-2 gap-4 text-sm text-muted-foreground md:grid-cols-4 [&_dd:first-of-type]:font-kh-interface [&_dd:first-of-type]:text-2xl [&_dd:first-of-type]:text-foreground'>
                <div>
                  <dt>Deltakere</dt>
                  <dd>{workload.participants}</dd>
                  <dd>{workload.groups} grupper</dd>
                </div>
                <div>
                  <dt>Matcher</dt>
                  <dd>{workload.matches}</dd>
                  {progress.total > 0 && (
                    <dd>
                      {progress.groupTotal} gruppe,{' '}
                      {progress.total - progress.groupTotal} sluttspill
                    </dd>
                  )}
                </div>
                <div>
                  <dt>{loc.no.tournament.roundsPerPlayer}</dt>
                  <dd>
                    {workload.matches ? workload.minMatches : '–'}
                    {workload.minMatches !== workload.maxMatches &&
                      `–${workload.maxMatches}`}
                  </dd>
                  {!!config.advancementCount && (
                    <dd>
                      {config.eliminationType === 'double' ? 'Dobbel' : 'Enkel'}{' '}
                      utslagning
                    </dd>
                  )}
                </div>
                {details.completed && winners.length > 0 ? (
                  <div>
                    <dt>{winners.length === 1 ? 'Vinner' : 'Vinnere'}</dt>
                    <dd className='wrap-anywhere'>
                      {winners.map(u => u.shortName ?? u.firstName).join(', ')}
                    </dd>
                    <dd>{winners.map(u => getUserFullName(u)).join(', ')}</dd>
                  </div>
                ) : (
                  <TournamentFinish session={config.session} />
                )}
              </dl>
              <TournamentProgress details={details} />
            </Card>
          )
        )}
      </section>
      {details.completed && standings.length > 0 && (
        <Section
          title='Resultater'
          count={
            <Dialog>
              <DialogTrigger asChild>
                <Button variant='outline' size='sm'>
                  Vis alle {standings.length}
                </Button>
              </DialogTrigger>
              <AppDialogContent
                aria-describedby={undefined}
                className='md:max-w-[880px]'
                heading='Resultater'>
                <Podium entries={podium} className='desktop:grid-cols-1' />
                <div className='gap-4 md:columns-2'>
                  {standings
                    .filter(row => row.rank > 3)
                    .map(({ user, rank, detail }) => (
                      <UserRow
                        key={user.id}
                        item={user}
                        rank={rank}
                        className='min-h-12 break-inside-avoid rounded-none border-b bg-card px-3'>
                        {detail}
                      </UserRow>
                    ))}
                </div>
              </AppDialogContent>
            </Dialog>
          }>
          <Podium entries={podium} />
        </Section>
      )}
      {bracketFirst && bracket}
      {visibility !== 'stats_only' && groups.length > 0 && (
        <Section title='Grupper' count={groups.length}>
          <div className='leaderboards'>
            {groups.map(group => (
              <TournamentGroupPanel
                key={group.id}
                group={group}
                advancementCount={config.advancementCount}
                href={
                  draft
                    ? undefined
                    : `/sessions/${config.session}/tournament/groups/${group.id}`
                }
              />
            ))}
          </div>
          <p className='text-sm text-muted-foreground'>
            {loc.no.tournament.groupInfo(
              config.advancementCount,
              groups.length
            )}
          </p>
        </Section>
      )}
      {showMatches && groupMatches.length > 0 && (
        <Section
          title='Gruppematcher'
          count={`${progress.groupDecided}/${progress.groupTotal}`}>
          <div className='gap-4 md:columns-2 desktop:columns-3'>
            {groupMatches.map((match, i) => (
              <MatchRow
                compact
                item={match}
                key={match.id}
                hideTrack={visibility === 'hide_tracks'}
                className={`min-h-11 break-inside-avoid gap-2 rounded-none border-b bg-card px-3 py-2 ${i >= 10 && !all ? 'max-md:hidden' : ''}`}
                onClick={draft ? undefined : () => open(match)}
              />
            ))}
          </div>
          {draft && (
            <Collapsible>
              <CollapsibleTrigger
                type='button'
                className='cursor-pointer py-2 text-sm text-muted-foreground'>
                Vis kampdetaljer
              </CollapsibleTrigger>
              <CollapsibleContent>
                <MatchList
                  matches={groupMatches}
                  hideTracks={visibility === 'hide_tracks'}
                  draft
                />
              </CollapsibleContent>
            </Collapsible>
          )}
          {groupMatches.length > 10 && (
            <Button
              variant='outline'
              className='md:hidden'
              onClick={() => setAll(!all)}>
              {all ? 'Vis færre' : `Vis alle ${groupMatches.length}`}
            </Button>
          )}
        </Section>
      )}
      {!draft && details.tieBreakers.length > 0 && (
        <Section title='Tie-breakers' count={details.tieBreakers.length}>
          <TournamentTieBreakerPanel details={details} />
        </Section>
      )}
      {!bracketFirst && bracket}
    </>
  )
}
