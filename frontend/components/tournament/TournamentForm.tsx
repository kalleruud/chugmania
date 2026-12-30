import ConfirmationButton from '@/components/ConfirmationButton'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { trackToLookupItem } from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import type { EventRes } from '@common/models/socket.io'
import {
  previewVisibilities,
  type TournamentConfig,
  type TournamentDetails,
} from '@common/models/tournament'
import {
  getTournamentStages,
  needsTieBreakerTrack,
  stageName,
  tournamentEnabled,
} from '@common/utils/tournament'
import { useState } from 'react'
import { toast } from 'sonner'
import ComboboxMulti from '../ComboboxMulti'
import Combobox from '../combobox'
import { TrackRow } from '../track/TrackRow'
import { Button } from '../ui/button'
import { NativeSelect } from '../ui/native-select'
import DeleteTournamentDialog from './DeleteTournamentDialog'

const bracketGroups = [1, 2, 4, 8, 16]
const allGroups = Array.from({ length: 16 }, (_, i) => i + 1)

export default function TournamentForm({
  details,
  draft,
  configKey,
  conflict,
  change,
}: Readonly<{
  details: TournamentDetails
  draft?: TournamentConfig
  configKey?: string | null
  conflict: boolean
  change: (next?: TournamentConfig) => void
}>) {
  const { socket, isConnected } = useConnection()
  const { tracks, applyTournamentDetails } = useData()
  const [busy, setBusy] = useState(false)
  const disabled = busy || !isConnected || details.cancelled || conflict
  const config = draft ?? details.config
  const dirty = !!draft
  const { groupsCount, advancementCount } = config
  const enabled = tournamentEnabled(config)
  const startKey =
    disabled || dirty || details.notReadyReason ? null : details.previewKey
  const groupCounts = advancementCount ? bracketGroups : allGroups
  const stages = getTournamentStages(config, details.participants.length)
  const items =
    tracks?.filter(track => !track.deletedAt).map(trackToLookupItem) ?? []

  function changeGroups(count: number) {
    change({
      ...config,
      groupsCount: count,
      advancementCount:
        count === 1 && advancementCount === 1 ? 2 : advancementCount,
      previewVisibility:
        !count && config.previewVisibility === 'groups_only'
          ? 'stats_only'
          : config.previewVisibility,
    })
  }

  async function submit(action: 'save' | 'start') {
    if (disabled) return
    setBusy(true)
    try {
      let response: EventRes<'update_tournament'>
      if (action === 'start') {
        if (!startKey) return
        response = await socket.emitWithAck('start_tournament', {
          session: config.session,
          previewKey: startKey,
        })
      } else {
        if (!draft) return
        response = configKey
          ? await socket.emitWithAck('update_tournament', { config, configKey })
          : await socket.emitWithAck('create_tournament', config)
      }
      if ('details' in response)
        applyTournamentDetails(response.details, config.session)
      if (!response.success) throw new Error(response.message)
      change()
      toast.success(
        action === 'start' ? loc.no.tournament.started : loc.no.tournament.saved
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className='flex min-w-0 flex-col gap-4 rounded-sm border bg-background p-4'>
      <header className='flex items-center justify-between gap-2'>
        <h3>{loc.no.tournament.adminPanel}</h3>
        {configKey && (
          <DeleteTournamentDialog
            session={config.session}
            isDraft
            disabled={busy || dirty}
          />
        )}
      </header>
      <fieldset disabled={disabled} className='flex min-w-0 flex-col gap-4'>
        <div className='flex gap-2'>
          <label className='w-full'>
            Grupper
            <NativeSelect
              value={groupsCount}
              onChange={e => changeGroups(Number(e.target.value))}>
              <option value={0}>
                {advancementCount ? '0 (kun sluttspill)' : '0 (deaktivert)'}
              </option>
              {groupCounts.map(count => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label hidden={!groupsCount} className='w-full'>
            Videre fra hver gruppe
            <NativeSelect
              value={advancementCount}
              onChange={e =>
                change({ ...config, advancementCount: Number(e.target.value) })
              }>
              <option value={0}>0 (kun grupper)</option>
              {[1, 2, 4]
                .filter(n => n * groupsCount >= 2)
                .map(count => (
                  <option
                    key={count}
                    value={count}
                    disabled={!bracketGroups.includes(groupsCount)}>
                    {count}
                  </option>
                ))}
            </NativeSelect>
          </label>
        </div>
        <label hidden={!enabled}>
          Forhåndsvisning for deltakere
          <NativeSelect
            value={config.previewVisibility}
            onChange={event => {
              const previewVisibility = previewVisibilities.find(
                v => v === event.target.value
              )
              if (previewVisibility) change({ ...config, previewVisibility })
            }}>
            <option value='visible'>Vis alt</option>
            <option value='hide_tracks'>Skjul baner</option>
            {groupsCount > 0 && (
              <option value='groups_only'>Vis bare grupper</option>
            )}
            <option value='stats_only'>Skjul alt</option>
          </NativeSelect>
        </label>
        <label hidden={!advancementCount}>
          Eliminering
          <NativeSelect
            value={config.eliminationType}
            onChange={e => {
              if (e.target.value === 'single' || e.target.value === 'double')
                change({ ...config, eliminationType: e.target.value })
            }}>
            <option value='single'>Enkel eliminering</option>
            <option value='double'>Dobbel eliminering</option>
          </NativeSelect>
        </label>
        <label hidden={!needsTieBreakerTrack(config)}>
          {loc.no.tournament.tieBreakerTrack}
          <Combobox
            items={items}
            CustomRow={TrackRow}
            selected={
              items.find(item => item.id === config.tieBreakerTrack) ?? null
            }
            setSelected={item =>
              change({ ...config, tieBreakerTrack: item?.id ?? null })
            }
            required
            placeholder={loc.no.tournament.tieBreakerTrackRequired}
          />
        </label>
        {stages.map(stage => (
          <div key={stage}>
            <p>{stageName(stage)}</p>
            <ComboboxMulti
              items={items}
              CustomRow={TrackRow}
              selected={(config.stageTracks[stage] ?? []).flatMap(id => {
                const item = items.find(track => track.id === id)
                return item ? [item] : []
              })}
              setSelected={selected =>
                change({
                  ...config,
                  stageTracks: {
                    ...config.stageTracks,
                    [stage]: selected.map(track => track.id),
                  },
                })
              }
              placeholder='Velg baner i rekkefølge'
            />
          </div>
        ))}
      </fieldset>
      {details.notReadyReason &&
        details.notReadyReason !== loc.no.tournament.awaitingSignups && (
          <p role='status' className='text-sm text-muted-foreground'>
            {details.notReadyReason}
          </p>
        )}
      {dirty && (
        <p role='status' className='text-sm text-muted-foreground'>
          {loc.no.tournament.unsaved}
        </p>
      )}
      {conflict && (
        <p role='alert' className='text-sm text-destructive'>
          {loc.no.tournament.configConflict}
        </p>
      )}
      <div className='flex flex-wrap gap-2'>
        <Button
          type='button'
          disabled={disabled || !dirty}
          onClick={() => void submit('save')}>
          {loc.no.tournament.saveChanges}
        </Button>
        {dirty && (
          <Button
            type='button'
            variant='outline'
            disabled={busy}
            onClick={() => change()}>
            {conflict ? loc.no.tournament.reload : loc.no.tournament.discard}
          </Button>
        )}
        {configKey && enabled && (
          <ConfirmationButton
            key={details.previewKey}
            type='button'
            disabled={!startKey}
            confirmText={loc.no.tournament.startConfirm}
            onClick={() => void submit('start')}>
            {loc.no.tournament.start}
          </ConfirmationButton>
        )}
      </div>
    </section>
  )
}
