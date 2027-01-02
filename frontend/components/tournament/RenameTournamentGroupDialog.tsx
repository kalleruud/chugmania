import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import {
  MAX_TOURNAMENT_GROUP_NAME_LENGTH,
  type TournamentGroup,
} from '@common/models/tournament'
import { toast } from 'sonner'
import TextInputDialog from '../TextInputDialog'
import { Button } from '../ui/button'

export default function RenameTournamentGroupDialog({
  session,
  group,
}: Readonly<{ session: string; group: TournamentGroup }>) {
  const { socket } = useConnection()
  const text = loc.no.tournament
  async function rename(name: string) {
    if (name.length > MAX_TOURNAMENT_GROUP_NAME_LENGTH)
      throw new Error(text.invalidGroupName)
    const response = await socket.emitWithAck('rename_tournament_group', {
      session,
      groupId: group.id,
      name,
    })
    if (!response.success) throw new Error(response.message)
    toast.success(text.groupRenamed)
  }
  return (
    <TextInputDialog
      title={text.renameGroup}
      description={text.renameGroupDescription}
      aria-label={text.groupName}
      required
      initial={group.name}
      placeholder={text.groupName}
      maxLength={MAX_TOURNAMENT_GROUP_NAME_LENGTH}
      cancelVariant='ghost'
      save={rename}>
      <Button variant='outline' size='sm'>
        {text.renameGroup}
      </Button>
    </TextInputDialog>
  )
}
