import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import type { Track } from '@common/models/track'
import { TrashIcon } from '@heroicons/react/24/solid'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog'

export default function DeleteTrackDialog({
  track,
}: Readonly<{ track: Track }>) {
  const { socket, isConnected } = useConnection()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  async function deleteTrack() {
    setPending(true)
    try {
      const response = await socket.emitWithAck('delete_track', {
        type: 'DeleteTrackRequest',
        id: track.id,
      })
      if (!response.success) throw new Error(response.message)
      toast.success(loc.no.tracks.delete.deleted)
      setOpen(false)
      navigate('/tracks')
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
          variant='ghost'
          size='sm'
          className='w-fit text-destructive'
          disabled={!isConnected}>
          <TrashIcon />
          {loc.no.tracks.delete.title}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{loc.no.tracks.delete.title}</DialogTitle>
          <DialogDescription>
            {loc.no.tracks.delete.description}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button' variant='outline' disabled={pending}>
              {loc.no.common.cancel}
            </Button>
          </DialogClose>
          <Button
            type='button'
            variant='destructive'
            disabled={pending || !isConnected}
            onClick={deleteTrack}>
            {loc.no.common.delete}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
