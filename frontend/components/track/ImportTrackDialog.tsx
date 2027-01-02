import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { getTrackName } from '@common/models/track'
import { PlusIcon } from '@heroicons/react/24/solid'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import TextInputDialog from '../TextInputDialog'
import { Button } from '../ui/button'

export default function ImportTrackDialog() {
  const { socket, isConnected } = useConnection()
  const navigate = useNavigate()
  const text = loc.no.tracks.import
  async function importTrack(url: string) {
    const response = await socket.emitWithAck('import_track', { url })
    if (!response.success) throw new Error(response.message)
    const name = getTrackName(response.track)
    toast.success(response.created ? text.added(name) : text.updated(name))
    void navigate('/tracks/' + response.track.id)
  }
  return (
    <TextInputDialog
      title={text.title}
      description={text.description}
      aria-label={text.link}
      type='url'
      inputMode='url'
      required
      placeholder='https://trackmania.exchange/mapshow/…'
      submitLabel={text.submit}
      timeoutMs={30_000}
      save={importTrack}>
      <Button disabled={!isConnected}>
        <PlusIcon data-icon='inline-start' />
        Legg til
      </Button>
    </TextInputDialog>
  )
}
