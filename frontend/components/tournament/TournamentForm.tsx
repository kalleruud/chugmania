import ConfirmationButton from '@/components/ConfirmationButton'
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field'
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
import { toast } from 'sonner'
import ComboboxMulti from '../ComboboxMulti'
import Combobox from '../combobox'
import { TrackRow } from '../track/TrackRow'
import { Button } from '../ui/button'
import { NativeSelect, NativeSelectOption } from '../ui/native-select'

const bracketGroups = [1, 2, 4, 8, 16]
const allGroups = Array.from({ length: 16 }, (_, i) => i + 1)

export default function TournamentForm({
  details,
  draft,
  configKey,
  conflict,
  busy,
  setBusy,
  change,
}: Readonly<{
  details: TournamentDetails
  draft?: TournamentConfig
  configKey?: string | null
  conflict: boolean
  busy: boolean
  setBusy: (value: boolean) => void
  change: (next?: TournamentConfig) => void
}>) {
  const { socket, isConnected } = useConnection()
  const { tracks, applyTournamentDetails } = useData()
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
      <FieldSet disabled={disabled} className='min-w-0'>
        <FieldGroup className='gap-4'>
          <div className='flex gap-2'>
            <Field className='min-w-0 gap-1'>
              <FieldLabel htmlFor='select-grupper'>Grupper</FieldLabel>
              <NativeSelect
                id='select-grupper'
                value={groupsCount}
                onChange={e => changeGroups(Number(e.target.value))}>
                <NativeSelectOption value={0}>
                  {advancementCount ? '0 (kun sluttspill)' : '0 (deaktivert)'}
                </NativeSelectOption>
                {groupCounts.map(count => (
                  <NativeSelectOption key={count} value={count}>
                    {count}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field hidden={!groupsCount} className='min-w-0 gap-1'>
              <FieldLabel htmlFor='select-videre'>
                Videre fra hver gruppe
              </FieldLabel>
              <NativeSelect
                id='select-videre'
                value={advancementCount}
                onChange={e =>
                  change({
                    ...config,
                    advancementCount: Number(e.target.value),
                  })
                }>
                <NativeSelectOption value={0}>
                  0 (kun grupper)
                </NativeSelectOption>
                {[1, 2, 4]
                  .filter(n => n * groupsCount >= 2)
                  .map(count => (
                    <NativeSelectOption
                      key={count}
                      value={count}
                      disabled={!bracketGroups.includes(groupsCount)}>
                      {count}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </Field>
          </div>
          <Field hidden={!enabled} className='min-w-0 gap-1'>
            <FieldLabel htmlFor='select-forhandsvisning'>
              Forhåndsvisning for deltakere
            </FieldLabel>
            <NativeSelect
              id='select-forhandsvisning'
              value={config.previewVisibility}
              onChange={event => {
                const previewVisibility = previewVisibilities.find(
                  v => v === event.target.value
                )
                if (previewVisibility) change({ ...config, previewVisibility })
              }}>
              <NativeSelectOption value='visible'>Vis alt</NativeSelectOption>
              <NativeSelectOption value='hide_tracks'>
                Skjul baner
              </NativeSelectOption>
              {groupsCount > 0 && (
                <NativeSelectOption value='groups_only'>
                  Vis bare grupper
                </NativeSelectOption>
              )}
              <NativeSelectOption value='stats_only'>
                Skjul alt
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field hidden={!advancementCount} className='min-w-0 gap-1'>
            <FieldLabel htmlFor='select-eliminering'>Eliminering</FieldLabel>
            <NativeSelect
              id='select-eliminering'
              value={config.eliminationType}
              onChange={e => {
                if (e.target.value === 'single' || e.target.value === 'double')
                  change({ ...config, eliminationType: e.target.value })
              }}>
              <NativeSelectOption value='single'>
                Enkel eliminering
              </NativeSelectOption>
              <NativeSelectOption value='double'>
                Dobbel eliminering
              </NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field hidden={!needsTieBreakerTrack(config)} className='gap-1'>
            <FieldTitle>{loc.no.tournament.tieBreakerTrack}</FieldTitle>
            <Combobox
              items={items}
              CustomRow={TrackRow}
              selected={
                items.find(item => item.id === config.tieBreakerTrack) ?? null
              }
              setSelected={item =>
                change({ ...config, tieBreakerTrack: item?.id ?? null })
              }
              placeholder={loc.no.tournament.tieBreakerTrackRequired}
            />
          </Field>
          {stages.map(stage => (
            <Field key={stage} className='gap-1'>
              <FieldTitle>{stageName(stage)}</FieldTitle>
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
            </Field>
          ))}
        </FieldGroup>
      </FieldSet>
      {dirty && (
        <p role='status' className='text-sm text-muted-foreground'>
          {loc.no.tournament.unsaved}
        </p>
      )}
      {conflict && <FieldError>{loc.no.tournament.configConflict}</FieldError>}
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
