import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import ConfirmationButton from '@/components/ConfirmationButton'
import { PageBreadcrumb } from '@/components/PageHeader'
import PageSpinner from '@/components/PageSpinner'
import SessionCard from '@/components/session/SessionCard'
import SessionDatePoll from '@/components/session/SessionDatePoll'
import SessionForm from '@/components/session/SessionForm'
import SessionSignupButton from '@/components/session/SessionSignupButton'
import SessionSignupPanel, {
  SignupProgress,
} from '@/components/session/SessionSignupPanel'
import { ViewMenu } from '@/components/timeentries/ViewMenu'
import TournamentTab from '@/components/tournament/TournamentTab'
import TrackLeaderboard from '@/components/track/TrackLeaderboard'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Empty } from '@/components/ui/empty'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useDetailRecord } from '@/hooks/useDetailRecord'
import { useRsvp } from '@/hooks/useRsvp'
import { useView } from '@/hooks/useView'
import loc from '@common/locale/locales'
import { isUpcoming } from '@common/utils/date'
import { tournamentEnabled } from '@common/utils/tournament'
import { PencilIcon, PlusIcon, Trash2, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { SubscribeButton } from './SessionsContent'

export default function SessionPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [view, setView] = useView()
  const { socket, isConnected } = useConnection()
  const { open } = useTimeEntryInput()
  const { sessions, tracks, timeEntries, matches, tournaments, isLoadingData } =
    useData()
  const { loggedInUser, isLoggedIn, isLoading } = useAuth()
  const session = useDetailRecord(
    isLoading ? undefined : sessions,
    'sessions',
    loc.no.session.deleted
  )
  const rsvp = useRsvp(session)
  const [editDialogOpen, setEditDialogOpen] = useState(false)

  const isAdmin = isLoggedIn && loggedInUser.role === 'admin'
  const isModerator = isLoggedIn && loggedInUser.role === 'moderator'
  const canEdit = isAdmin || isModerator

  const handleDeleteSession = (sessionId: string) => {
    toast.promise(
      socket
        .emitWithAck('delete_session', {
          id: sessionId,
        })
        .then(r => {
          if (!r.success) throw new Error(r.message)
          return r
        }),
      {
        loading: 'Sletter session...',
        error: (err: Error) => `Sletting feilet: ${err.message}`,
      }
    )
  }

  if (isLoadingData || !session) {
    return <PageSpinner />
  }

  const isCancelled = session.status === 'cancelled'
  const { isPollOpen } = rsvp
  const tournament = tournaments.find(t => t.config.session === session.id)
  const laps = timeEntries.filter(e => e.session === session.id)
  const games = matches.filter(m => m.session === session.id && !m.tournament)
  const hasResults = laps.length + games.length > 0
  const hasTournament =
    !!tournament &&
    (!tournament.canConfigure || tournamentEnabled(tournament.config))
  const upcoming = isUpcoming(session)
  const participants = <SessionSignupPanel session={session} rsvp={rsvp} />
  const roster = (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant='outline' size={upcoming ? 'sm' : 'default'}>
          <Users data-icon='inline-start' />
          {upcoming ? 'Vis alle' : 'Deltakere'}
        </Button>
      </DialogTrigger>
      <AppDialogContent
        aria-describedby={undefined}
        className='md:max-w-[880px] [&_.toolbar]:sticky [&_.toolbar]:top-0 [&_.toolbar]:z-1 [&_.toolbar]:bg-background [&_.toolbar]:pr-12'>
        <DialogTitle className='sr-only'>Deltakere</DialogTitle>
        {participants}
      </AppDialogContent>
    </Dialog>
  )
  const showResults = !upcoming || hasResults
  const newRun = !isCancelled && (
    <Button
      disabled={!isConnected}
      onClick={() => open({ session: session.id })}>
      <PlusIcon data-icon='inline-start' />
      Ny kjøring
    </Button>
  )
  const results = (action: ReactNode = newRun) => (
    <section className='section'>
      <div className='toolbar mb-4'>
        {!hasTournament && <h2>Resultater</h2>}
        <div className='flex flex-wrap gap-2'>
          <ViewMenu view={view} onChange={setView} />
          {action}
        </div>
      </div>
      <TrackLeaderboard
        tracks={tracks}
        entries={laps}
        matches={games}
        view={view}
        session={session.id}
      />
      {!hasResults && (
        <Empty className='border border-dashed text-muted-foreground'>
          {loc.no.common.noItems}
        </Empty>
      )}
    </section>
  )
  const tournamentTab = (
    <TournamentTab
      key={`${session.id}-${loggedInUser?.id}`}
      session={session}
      renderResults={!hasTournament && showResults ? results : undefined}
    />
  )
  const withoutTournament =
    canEdit && !isCancelled ? tournamentTab : showResults && results()
  return (
    <div>
      <PageBreadcrumb
        title={session.name}
        parents={[{ to: '/sessions', title: loc.no.session.title }]}
        hideTitleOnPhone
      />

      <SessionCard item={session} hideLink>
        {upcoming && <SessionSignupButton {...rsvp} />}
        <SubscribeButton />
        {!upcoming && roster}
        {canEdit && (
          <div className='flex gap-2'>
            <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  variant='outline'
                  size='icon'
                  aria-label={loc.no.session.edit}>
                  <PencilIcon data-icon='inline-start' />
                </Button>
              </DialogTrigger>
              <AppDialogContent
                aria-describedby={undefined}
                heading={loc.no.session.edit}>
                <SessionForm
                  id='editForm'
                  variant='edit'
                  session={session}
                  onSubmitResponse={success => {
                    if (success) setEditDialogOpen(false)
                  }}
                />
                <DialogFooter>
                  <DialogCancel disabled={isLoading} />
                  <ConfirmationButton form='editForm' disabled={isLoading}>
                    {loc.no.common.continue}
                  </ConfirmationButton>
                </DialogFooter>
              </AppDialogContent>
            </Dialog>

            <ConfirmationButton
              variant='destructive'
              size='icon'
              aria-label={loc.no.common.delete}
              onClick={() => handleDeleteSession(session.id)}
              disabled={isLoading}>
              <Trash2 data-icon='inline-start' />
            </ConfirmationButton>
          </div>
        )}
      </SessionCard>
      {isPollOpen && <SessionDatePoll session={session} />}
      {upcoming && (
        <div className='section'>
          {hasTournament && !isPollOpen ? (
            <>
              <div className='toolbar mb-4'>
                <h2>Påmelding</h2>
                {roster}
              </div>
              <SignupProgress session={session} />
            </>
          ) : (
            participants
          )}
        </div>
      )}
      {hasTournament ? (
        <Tabs
          key={session.id}
          value={
            searchParams.get('tab') === 'session' ? 'session' : 'tournament'
          }
          onValueChange={tab => {
            const next = new URLSearchParams(searchParams)
            if (tab === 'session') next.set('tab', tab)
            else next.delete('tab')
            setSearchParams(next, { replace: true })
          }}
          className='gap-0'>
          <TabsList variant='line' className='gutter'>
            <TabsTrigger value='tournament'>Turnering</TabsTrigger>
            <TabsTrigger value='session'>Rundetider og matcher</TabsTrigger>
          </TabsList>
          <TabsContent
            value='tournament'
            forceMount={tournament.status === 'started' ? undefined : true}
            className='data-[state=inactive]:hidden'>
            {tournamentTab}
          </TabsContent>
          <TabsContent value='session'>{results()}</TabsContent>
        </Tabs>
      ) : (
        withoutTournament
      )}
    </div>
  )
}
