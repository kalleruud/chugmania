import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import type { Track } from '@common/models/track'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import ConfirmationButton from '../ConfirmationButton'

export default function DeleteTrackButton({
  track,
}: Readonly<{ track: Track }>) {
  const { socket, isConnected } = useConnection()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)

  async function deleteTrack() {
    setPending(true)
    try {
      const response = await socket.emitWithAck('delete_track', {
        id: track.id,
      })
      if (!response.success) throw new Error(response.message)
      toast.success(loc.no.tracks.deleted)
      navigate('/tracks')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <ConfirmationButton
      variant='destructive'
      size='icon'
      disabled={pending || !isConnected}
      onClick={deleteTrack}>
      <Trash2 data-icon='inline-start' />
      <span className='sr-only'>{loc.no.common.delete}</span>
    </ConfirmationButton>
  )
}
