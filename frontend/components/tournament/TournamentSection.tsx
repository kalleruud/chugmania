import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import { PencilIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog'
import { Empty } from '../ui/empty'
import TournamentForm from './TournamentForm'
import TournamentPanel from './TournamentPanel'

export default function TournamentSection({
  session,
}: {
  session: SessionWithSignups
}) {
  const { isLoggedIn, loggedInUser } = useAuth()
  const { socket, isConnected } = useConnection()
  const { tournaments, applyTournamentDetails } = useData()
  const [creating, setCreating] = useState(false)
  const details = tournaments?.find(
    tournament => tournament.config.session === session.id
  )
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'

  async function create() {
    if (creating || !isConnected || session.status === 'cancelled') return
    setCreating(true)
    try {
      const response = await socket.emitWithAck('create_tournament', {
        session: session.id,
      })
      if (!response.success) throw new Error(response.message)
      applyTournamentDetails(response.details, session.id)
      toast.success(loc.no.tournament.saved)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setCreating(false)
    }
  }

  const canConfigure = details?.status === 'draft' && details.canConfigure

  return (
    <section className='flex min-w-0 flex-col gap-4'>
      <header className='flex items-center justify-between gap-2'>
        <h2 className='text-2xl'>{loc.no.tournament.title}</h2>
        {canConfigure && (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant='outline' size='sm'>
                <PencilIcon />
                {loc.no.tournament.edit}
              </Button>
            </DialogTrigger>
            <DialogContent className='flex max-h-[calc(100dvh-2rem)] flex-col p-4 sm:max-w-xl sm:p-6'>
              <DialogHeader>
                <DialogTitle>{loc.no.tournament.edit}</DialogTitle>
              </DialogHeader>
              <TournamentForm key={details.id} details={details} />
            </DialogContent>
          </Dialog>
        )}
      </header>
      {details ? (
        <TournamentPanel details={details} />
      ) : (
        <Empty className='border border-input text-sm text-muted-foreground'>
          {canEdit ? (
            <Button
              variant='outline'
              size='sm'
              disabled={
                creating || !isConnected || session.status === 'cancelled'
              }
              onClick={() => void create()}>
              <PlusIcon />
              {loc.no.tournament.create}
            </Button>
          ) : (
            loc.no.common.noItems
          )}
        </Empty>
      )}
    </section>
  )
}
