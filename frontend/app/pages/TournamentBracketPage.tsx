import TournamentBracket from '@/components/tournament/bracket/TournamentBracket'
import { getBracketMatches } from '@/components/tournament/bracket/bracketLayout'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { XIcon } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'

export default function TournamentBracketPage() {
  const { id } = useParams()
  const { sessions, tournaments, isLoadingData } = useData()
  if (isLoadingData) {
    return (
      <div className='flex h-dvh items-center justify-center'>
        <Spinner className='size-6' />
      </div>
    )
  }
  const session = sessions.find(session => session.id === id)
  const tournament = tournaments.find(
    tournament => tournament.config.session === id
  )
  const matches = getBracketMatches(tournament?.matches ?? [])
  if (!session)
    throw new Error(loc.no.error.messages.not_in_db(`sessions/${id}`))
  const sessionPath = `/sessions/${session.id}?tab=tournament`
  if (!matches.length) return <Navigate to={sessionPath} replace />

  return (
    <div className='fixed inset-0 z-40 flex flex-col bg-background pt-safe'>
      <header className='flex items-center justify-between gap-4 border-b px-4 py-2'>
        <h3 className='truncate'>{session.name}</h3>
        <Button asChild variant='ghost' size='icon'>
          <Link to={sessionPath} aria-label={loc.no.tournament.closeBracket}>
            <XIcon />
          </Link>
        </Button>
      </header>
      <div className='min-h-0 flex-1'>
        <TournamentBracket matches={matches} fullscreen />
      </div>
    </div>
  )
}
