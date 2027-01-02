import { AppDialogContent, DialogCancel } from '@/components/AppDialog'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Dialog, DialogFooter, DialogTrigger } from '../ui/dialog'

export default function DeleteTournamentDialog({
  session,
  isDraft = false,
  disabled = false,
}: {
  session: string
  isDraft?: boolean
  disabled?: boolean
}) {
  const { socket, isConnected } = useConnection()
  const { applyTournamentDetails } = useData()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  async function deleteTournament(deleteRelatedResults: boolean) {
    setPending(true)
    try {
      socket.timeout(10_000)
      const response = await socket.emitWithAck('delete_tournament', {
        session,
        deleteRelatedResults,
      })
      if (!response.success) throw new Error(response.message)
      applyTournamentDetails(null, session)
      toast.success(loc.no.tournament.deleted)
      setOpen(false)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={value => {
        if (!pending) setOpen(value)
      }}>
      <DialogTrigger asChild>
        <Button
          type='button'
          variant='destructive'
          size='sm'
          disabled={disabled || !isConnected}>
          <Trash2 data-icon='inline-start' /> {loc.no.common.delete}
        </Button>
      </DialogTrigger>
      <AppDialogContent
        heading={loc.no.tournament.deleteTitle}
        description={
          isDraft
            ? loc.no.tournament.draftDeleteDescription
            : loc.no.tournament.deleteDescription
        }>
        <DialogFooter className='sm:flex-col'>
          {!isDraft && (
            <Button
              type='button'
              disabled={pending || !isConnected}
              variant='outline'
              onClick={() => deleteTournament(false)}>
              {loc.no.tournament.keepResults}
            </Button>
          )}
          <Button
            type='button'
            disabled={pending || !isConnected}
            variant='destructive'
            size='sm'
            onClick={() => deleteTournament(true)}>
            {isDraft ? loc.no.common.delete : loc.no.tournament.deleteResults}
          </Button>
          <DialogCancel disabled={pending} variant='ghost' />
        </DialogFooter>
      </AppDialogContent>
    </Dialog>
  )
}
