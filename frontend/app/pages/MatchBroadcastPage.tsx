import BroadcastNotice from '@/components/broadcast/BroadcastNotice'
import MatchBroadcastView from '@/components/broadcast/MatchBroadcastView'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useMatchBroadcast } from '@/hooks/useMatchBroadcast'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { Pencil } from 'lucide-react'
import { useParams } from 'react-router'

function LoadingScreen() {
  return (
    <main className='grid min-h-dvh place-items-center'>
      <Spinner />
    </main>
  )
}

type MatchBroadcastScreenProps = {
  listedMatch: Match
  users: UserInfo[]
  tracks: Track[]
}

function MatchBroadcastScreen({
  listedMatch,
  users,
  tracks,
}: Readonly<MatchBroadcastScreenProps>) {
  const { isLoggedIn, loggedInUser } = useAuth()
  const { openMatch } = useTimeEntryInput()
  const { broadcast, problem, message } = useMatchBroadcast(listedMatch)

  if (!broadcast && !problem) return <LoadingScreen />

  const match = broadcast?.match ?? listedMatch
  const closeTo = match.session ? `/sessions/${match.session}` : '/'
  const problemLabel = problem && loc.no.broadcast[problem]
  const canEdit =
    isLoggedIn && loggedInUser.role !== 'user' && !match.tournament?.readOnly

  if (!broadcast) {
    return (
      <BroadcastNotice
        title={loc.no.broadcast.failed}
        description={message ?? problemLabel}
        closeTo={closeTo}
        actions={
          canEdit && (
            <Button variant='outline' onClick={() => openMatch(match)}>
              {loc.no.match.edit}
            </Button>
          )
        }
      />
    )
  }

  return (
    <MatchBroadcastView
      broadcast={broadcast}
      users={users}
      track={tracks.find(track => track.id === match.track)}
      problem={problemLabel}
      closeTo={closeTo}
      actions={
        canEdit && (
          <Button
            variant='ghost'
            size='icon-sm'
            aria-label={loc.no.match.edit}
            onClick={() => openMatch(match)}>
            <Pencil data-icon='inline-start' />
          </Button>
        )
      }
    />
  )
}

export default function MatchBroadcastPage() {
  const { id } = useParams()
  const { matches, users, tracks, isLoadingData } = useData()

  if (isLoadingData) return <LoadingScreen />

  const listedMatch = matches.find(match => match.id === id)
  if (!listedMatch) {
    return (
      <BroadcastNotice title={loc.no.broadcast.matchNotFound} closeTo='/' />
    )
  }

  return (
    <MatchBroadcastScreen
      key={listedMatch.id}
      listedMatch={listedMatch}
      users={users}
      tracks={tracks}
    />
  )
}
