import MatchList from '@/components/match/MatchList'
import RenameTournamentGroupDialog from '@/components/tournament/RenameTournamentGroupDialog'
import TournamentGroupTable from '@/components/tournament/TournamentGroupTable'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { useParams } from 'react-router'

export default function TournamentGroupPage() {
  const { id, groupId } = useParams()
  const { sessions, tournaments, isLoadingData } = useData()
  const { loggedInUser, isLoggedIn } = useAuth()
  if (isLoadingData) {
    return (
      <div className='flex h-dvh items-center justify-center'>
        <Spinner className='size-6' />
      </div>
    )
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
    <div className='flex min-w-0 flex-col gap-6'>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink to='/'>{loc.no.common.home}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink to='/sessions'>
              {loc.no.session.title}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink to={`/sessions/${session.id}`}>
              {session.name}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {loc.no.tournament.group} {group.code}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className='flex flex-wrap items-end justify-between gap-4'>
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

      <section>
        <TournamentGroupTable
          className='rounded border bg-background-secondary'
          group={group}
          advancementCount={tournament.config.advancementCount}
        />

        <div className='flex items-center gap-2 rounded p-2'>
          <div className='size-2 rounded-full bg-primary' />
          <p className='text-sm text-muted-foreground'>
            {loc.no.tournament.groupInfo(tournament.config.advancementCount)}
          </p>
        </div>
      </section>

      <section className='flex flex-col gap-4 rounded-sm border bg-background p-4'>
        <h2 className='text-xl wrap-break-word sm:text-2xl'>
          {loc.no.tournament.groupMatches}
        </h2>
        <MatchList matches={matches} managed trackSeparators />
      </section>
    </div>
  )
}
