import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import { MAX_TRACK_NICKNAME_LENGTH, type Track } from '@common/models/track'
import { PencilIcon } from '@heroicons/react/24/solid'
import { toast } from 'sonner'
import TextInputDialog from '../TextInputDialog'
import { Button } from '../ui/button'

export default function TrackNicknameDialog({
  track,
}: Readonly<{ track: Track }>) {
  const { socket, isConnected } = useConnection()
  const text = loc.no.tracks.nickname
  const title = track.nickname ? text.edit : text.add
  async function save(nickname: string) {
    const response = await socket.emitWithAck('edit_track', {
      id: track.id,
      nickname: nickname || null,
    })
    if (!response.success) throw new Error(response.message)
    toast.success(response.track.nickname ? text.saved : text.removed)
  }
  return (
    <TextInputDialog
      title={title}
      description={text.description}
      label={text.title}
      initial={track.nickname ?? ''}
      placeholder={'#' + track.name}
      maxLength={MAX_TRACK_NICKNAME_LENGTH}
      save={save}>
      <Button
        variant='outline'
        size='icon'
        className='text-muted-foreground'
        disabled={!isConnected}>
        <PencilIcon data-icon='inline-start' />
        <span className='sr-only'>{title}</span>
      </Button>
    </TextInputDialog>
  )
}
