import { PageBreadcrumb } from '@/components/PageHeader'
import PageSpinner from '@/components/PageSpinner'
import MatchList from '@/components/match/MatchList'
import RenameTournamentGroupDialog from '@/components/tournament/RenameTournamentGroupDialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link, useParams } from 'react-router'

export default function TournamentGroupPage() {
  const { id, groupId } = useParams()
  const { sessions, tournaments, users, isLoadingData } = useData()
  const { loggedInUser, isLoggedIn } = useAuth()
  if (isLoadingData) {
    return <PageSpinner />
  }
  const session = sessions.find(session => session.id === id)
  const tournament = tournaments.find(
    tournament =>
      tournament.config.session === id && tournament.status === 'started'
  )
  const group = tournament?.groups.find(group => group.id === groupId)
  if (!session || !tournament || !group)
    throw new Error(loc.no.tournament.invalidGroup)
  const matches = tournament.matches.filter(
    match => match.tournament?.groupId === group.id
  )
  const canRename = isLoggedIn && loggedInUser.role !== 'user'

  return (
    <div className='min-w-0'>
      <PageBreadcrumb
        title={loc.no.tournament.group + ' ' + group.code}
        parents={[
          { to: '/sessions', title: loc.no.session.title },
          { to: '/sessions/' + session.id, title: session.name },
        ]}
      />

      <header className='section toolbar items-end pt-0'>
        <div className='min-w-0'>
          <p className='font-f1 text-sm text-muted-foreground uppercase'>
            {loc.no.tournament.group} {group.code}
          </p>
          <h1 className='wrap-break-word'>{group.name}</h1>
          <p className='mt-2 text-sm text-muted-foreground'>
            {loc.no.tournament.groupProgress(
              group.progress.decided,
              group.progress.total
            )}
          </p>
        </div>
        {canRename && (
          <RenameTournamentGroupDialog
            key={group.id}
            session={session.id}
            group={group}
          />
        )}
      </header>

      <section className='section'>
        <div className='toolbar mb-6'>
          <h2>Tabell</h2>
          <span className='font-kh-interface text-sm text-muted-foreground uppercase'>
            {group.standings.length} spillere
          </span>
        </div>
        <Card className='gap-0 overflow-x-auto px-1 py-0'>
          <Table className='group-standings table-auto border-separate border-spacing-x-2 border-spacing-y-3 md:border-spacing-x-4'>
            <TableCaption className='sr-only'>
              {loc.no.tournament.groupStandings}
            </TableCaption>

            <TableHeader className='border-b text-sm text-muted-foreground'>
              <TableRow>
                <TableHead scope='col' className='text-left font-medium'>
                  {loc.no.tournament.rank}
                </TableHead>
                <TableHead scope='col' className='w-full text-left font-medium'>
                  {loc.no.user.role.user}
                </TableHead>
                <TableHead scope='col' className='text-right font-medium'>
                  {loc.no.tournament.wins}
                </TableHead>
                <TableHead scope='col' className='text-right font-medium'>
                  {loc.no.tournament.losses}
                </TableHead>
                <TableHead scope='col' className='text-right font-medium'>
                  {loc.no.tournament.matchesPlayed}
                </TableHead>
                <TableHead scope='col' className='font-medium'>
                  {loc.no.tournament.winPercentage}
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {group.standings.map(standing => {
                const user = users.find(user => user.id === standing.user)
                if (!user) return null

                return (
                  <Fragment key={standing.user}>
                    <TableRow className='tabular-nums'>
                      <TableCell
                        className={cn(
                          'text-center font-kh-interface font-bold',
                          standing.rank <= tournament.config.advancementCount &&
                            'text-primary'
                        )}>
                        {standing.rank}
                      </TableCell>
                      <TableHead
                        scope='row'
                        className='-ml-2 block min-w-0 flex-1 truncate text-start font-f1 uppercase'>
                        <Button variant='ghost' size='sm' asChild>
                          <Link to={'/users/' + user.id}>
                            <span className='font-bold sm:hidden'>
                              {user.shortName || user.firstName}
                            </span>
                            <span className='mr-1 hidden font-medium sm:inline'>
                              {user.firstName}
                            </span>
                            <span className='hidden font-bold sm:inline'>
                              {user.lastName}
                            </span>
                            <ChevronRight className='size-4 text-muted-foreground' />
                          </Link>
                        </Button>
                      </TableHead>
                      <TableCell className='text-right font-kh-interface'>
                        {standing.wins}
                      </TableCell>
                      <TableCell className='text-right font-kh-interface'>
                        {standing.losses}
                      </TableCell>
                      <TableCell className='text-right font-kh-interface'>
                        {standing.matchesPlayed}
                      </TableCell>
                      <TableCell>
                        <Progress
                          className='w-12 md:w-24'
                          value={standing.winPercentage}
                          aria-valuenow={standing.winPercentage}
                        />
                      </TableCell>
                    </TableRow>
                    {standing.explanation && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className='text-center text-xs text-muted-foreground'>
                          {
                            loc.no.tournament.standingExplanation[
                              standing.explanation
                            ]
                          }
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        </Card>

        <div className='flex items-center gap-2 rounded p-2'>
          <div className='size-2 rounded-full bg-primary' />
          <p className='text-sm text-muted-foreground'>
            {loc.no.tournament.groupInfo(
              tournament.config.advancementCount,
              tournament.groups.length
            )}
          </p>
        </div>
      </section>

      <section className='section flex flex-col gap-4'>
        <h2 className='text-xl wrap-break-word sm:text-2xl'>
          {loc.no.tournament.groupMatches}
        </h2>
        <MatchList matches={matches} />
      </section>
    </div>
  )
}
