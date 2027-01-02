import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { PreviewScheduleContext } from '@/hooks/useSchedule'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import type {
  TournamentConfig,
  TournamentDetails,
} from '@common/models/tournament'
import { defaultTournamentConfig } from '@common/utils/tournament'
import { PlusIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button } from '../ui/button'
import { Spinner } from '../ui/spinner'
import TournamentForm from './TournamentForm'
import TournamentPanel from './TournamentPanel'

export default function TournamentTab({
  session,
  renderResults,
}: {
  session: SessionWithSignups
  renderResults?: (action?: ReactNode) => ReactNode
}) {
  const { isLoggedIn, loggedInUser } = useAuth()
  const { socket, isConnected } = useConnection()
  const { tournaments } = useData()
  const [edit, setEdit] = useState<{
    config: TournamentConfig
    key?: string | null
  }>()
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<TournamentDetails>()
  const details = tournaments?.find(
    tournament => tournament.config.session === session.id
  )
  const canEdit = isLoggedIn && loggedInUser.role !== 'user'

  const conflict = !!edit && edit.key !== details?.configKey

  function change(config?: TournamentConfig) {
    if (config && conflict) return
    if (!config || JSON.stringify(config) === JSON.stringify(details?.config)) {
      setEdit(undefined)
      setPreview(undefined)
    } else setEdit({ config, key: details?.configKey })
  }

  useEffect(() => {
    if (!edit || conflict || !isConnected) return
    let current = true
    const timer = setTimeout(async () => {
      try {
        socket.timeout(10_000)
        const response = await socket.emitWithAck(
          'preview_tournament',
          edit.config
        )
        if (!current) return
        if (!response.success) throw new Error(response.message)
        setPreview(response.details)
      } catch (error) {
        if (!current) return
        toast.error(error instanceof Error ? error.message : String(error))
        if (!details && !preview) setEdit(undefined)
      }
    }, 100)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [edit, conflict, session, details?.previewKey, isConnected, socket])

  if (!details && !edit) {
    if (!canEdit || session.status === 'cancelled') return null
    const create = (
      <Button
        disabled={!isConnected}
        onClick={() =>
          change(defaultTournamentConfig(session.id, loggedInUser.id))
        }>
        <PlusIcon data-icon='inline-start' />
        {loc.no.tournament.create}
      </Button>
    )
    return renderResults ? (
      renderResults(create)
    ) : (
      <div className='section'>{create}</div>
    )
  }
  if (details && (details.status === 'started' || !details.canConfigure))
    return <TournamentPanel details={details} />

  const view = preview ?? details
  if (!view) return <Spinner />
  return (
    <>
      <PreviewScheduleContext value={view.schedule}>
        <TournamentPanel details={view} editing={!!edit || busy}>
          <TournamentForm
            details={view}
            draft={edit?.config}
            busy={busy}
            setBusy={setBusy}
            configKey={details?.configKey}
            conflict={conflict}
            change={change}
          />
        </TournamentPanel>
      </PreviewScheduleContext>
      {renderResults?.(edit ? null : undefined)}
    </>
  )
}
