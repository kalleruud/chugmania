import TrackMinimap from '@/components/track/TrackMinimap'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useBroadcast } from '@/hooks/useBroadcast'
import { useTrackImage } from '@/hooks/useTrackImage'
import { clock, race, type Racer } from '@/lib/broadcast'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import type { Track } from '@common/models/track'
import { isInactiveFinalReset } from '@common/utils/tournament'
import { Maximize, Minimize, Pencil, X } from 'lucide-react'
import { useEffect, useState, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import './broadcast.css'

function lapState(lap: Racer['laps'][number], bestLap: number) {
  if (lap.ms === null) return 'empty'
  if (lap.live) return 'live'
  if (lap.ms === bestLap) return 'fastest'
  if (lap.improved) return 'personal'
  return undefined
}

function tone(value: number | null, best: number) {
  if (value === null || !Number.isFinite(best)) return undefined
  return value === best ? 'fastest' : 'regular'
}

function RaceBar({
  racer,
  rival,
  best,
  bestLap,
  bestChug,
}: {
  racer: Racer
  rival: Racer
  best: number[]
  bestLap: number
  bestChug: number
}) {
  const current = racer.laps.findLastIndex(lap => lap.ms !== null)
  return (
    <div className='raceBar'>
      <strong title={[racer.name, racer.surname].join(' ').trim()}>
        <span ref={trackTextWidth}>{racer.short}</span>
      </strong>
      <div className='startMark'>
        <b className={tone(racer.throttle, bestChug)}>{clock(racer.chug)}</b>
      </div>
      {racer.laps.map((round, lap) => (
        <div className='raceLap' key={lap}>
          {round.sectors.map(({ value, improved, fraction, length }, i) => {
            const other = rival.laps[lap].sectors[i].value
            const slower = value !== null && other !== null && value > other
            let color = improved ? 'var(--mint)' : 'var(--yellow)'
            if (value === best[i]) color = 'var(--violet)'
            if (value === null && fraction < 1) color = 'white'
            const driven = value !== null
            const label = `S${i + 1} · ${clock(value)}`
            return (
              <div
                key={i}
                className='split'
                tabIndex={driven ? 0 : undefined}
                role={driven ? 'img' : undefined}
                aria-label={driven ? `Runde ${lap + 1} ${label}` : undefined}
                style={{ flex: length }}>
                <div>
                  <div
                    className={cn(fraction === 1 && 'done', slower && 'slower')}
                    style={{
                      backgroundColor: color,
                      width: `${fraction * 100}%`,
                    }}
                  />
                </div>
                {driven && <span aria-hidden>{label}</span>}
              </div>
            )
          })}
          <div className='finishLine'>
            <b
              className={cn(
                lapState(round, bestLap),
                lap === current && 'current'
              )}>
              {clock(round.ms)}
            </b>
          </div>
        </div>
      ))}
    </div>
  )
}

function trackTextWidth(element: HTMLElement | null) {
  if (!element) return
  const measure = () => {
    const fontSize = parseFloat(getComputedStyle(element).fontSize)
    const width = element.getBoundingClientRect().width / fontSize
    element.style.setProperty('--text-width', String(width))
  }
  measure()
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  return () => observer.disconnect()
}

function Lane({
  racer,
  leader,
  finished,
  bestTime,
}: {
  racer: Racer
  leader: number
  finished: boolean
  bestTime: number
}) {
  const { side, name, surname, time } = racer
  let rank = null
  if (leader >= 0) rank = leader === side ? 1 : 2
  const { winner, loser } = loc.no.match.form
  const standing = finished && rank && (rank === 1 ? winner : loser)
  return (
    <section data-rank={rank} className='lane'>
      <div className='identity'>
        <div className='names'>
          <h1
            className='signature font-northwell text-primary normal-case'
            ref={trackTextWidth}>
            {name || '\u00a0'}
          </h1>
          <h1 className='driver font-f1 uppercase' ref={trackTextWidth}>
            {surname || '\u00a0'}
          </h1>
        </div>
      </div>
      {(standing || time !== null) && (
        <div className='instrument'>
          {standing && <div className='standing'>{standing}</div>}
          <div className={cn('timer', tone(time, bestTime))}>
            {time === null ? '\u00a0' : clock(time)}
          </div>
        </div>
      )}
    </section>
  )
}

const denseSegments = 28
const denseLaps = 3

function Backdrop({ track }: { track: Track | undefined }) {
  const { imageUrl, onError } = useTrackImage(track)
  if (!imageUrl) return undefined
  return <img className='backdrop' src={imageUrl} alt='' onError={onError} />
}

function Centre({
  track,
  state,
  time,
  gap,
}: {
  track: Track | undefined
  state: string | undefined
  time: number | null
  gap: number
}) {
  return (
    <div className='spine'>
      <div className='centre'>
        {track && <TrackMinimap track={track} className='minimap' />}
        {track ? (
          <>
            {track.nickname && <strong>{track.nickname}</strong>}
            <p>
              <span className='text-primary'>#</span>
              {track.name}
            </p>
          </>
        ) : (
          <strong>Ukjent bane</strong>
        )}
        {state && <div className='state'>{state}</div>}
        {time !== null && (
          <>
            <div className='timer'>{clock(time)}</div>
            <div className='gap'>
              {gap > 0 ? `+${(Math.floor(gap) / 1000).toFixed(3)}` : '\u00a0'}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function isOrigin(state: unknown): state is { from: string } {
  return (
    typeof state === 'object' &&
    state !== null &&
    'from' in state &&
    typeof state.from === 'string'
  )
}

function statusLabel(
  match: Match,
  shown: Match['status'],
  awarded: boolean,
  isNow: boolean
) {
  if (awarded) return loc.no.tournament.awarded
  if (match.status === 'draft') return loc.no.common.status.draft
  if (match.status === 'planned' && isInactiveFinalReset(match))
    return loc.no.tournament.conditional
  if (match.status === 'planned' && isNow) return loc.no.activeEntry.ready
  return loc.no.common.status[shown]
}

export default function BroadcastPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { matches, users, tracks, isLoadingData } = useData()
  const { getNow } = useActiveEntries()
  const { isLoggedIn, loggedInUser } = useAuth()
  const { openMatch } = useTimeEntryInput()
  const found = matches?.find(item => item.id === id)
  const { data, elapsed, error, offline, message } = useBroadcast(found)
  const match = data?.match ?? found
  const [full, setFull] = useState(!!document.fullscreenElement)
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [])
  const origin = isOrigin(location.state) ? location.state.from : undefined
  const back = origin ?? (match?.session ? '/sessions/' + match.session : '/')
  const close = (event: MouseEvent) => {
    const modified =
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.button !== 0
    if (modified || !origin) return
    event.preventDefault()
    void navigate(-1)
  }
  const retrying = offline ? 'Frakoblet' : 'Henter på nytt'
  if (isLoadingData || (match && !data && !error))
    return (
      <main className='grid min-h-dvh place-items-center'>
        <Spinner />
      </main>
    )
  const canEdit =
    isLoggedIn && loggedInUser.role !== 'user' && !match?.tournament?.readOnly
  if (!match || !data)
    return (
      <main className='grid min-h-dvh place-items-center'>
        <Empty className='m-safe-or-4 max-w-2xl border border-dashed'>
          <EmptyHeader>
            <EmptyTitle>
              {match ? 'Kunne ikke hente tidene' : 'Fant ikke kampen'}
            </EmptyTitle>
            {match && (
              <EmptyDescription>{message ?? retrying}</EmptyDescription>
            )}
          </EmptyHeader>
          <EmptyContent>
            {match && canEdit && (
              <Button variant='outline' onClick={() => openMatch(match)}>
                {loc.no.match.edit}
              </Button>
            )}
            <Button variant='outline' asChild>
              <Link to={back} replace onClick={close}>
                Lukk
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </main>
    )
  const track = tracks.find(t => t.id === match.track)
  const {
    racers,
    gap,
    best,
    bestLap,
    bestChug,
    bestTime,
    leader,
    finished,
    running,
    stopped,
    aborted,
    raced,
  } = race(data, track, users, elapsed)
  const status = finished ? 'completed' : match.status
  const awarded = !!match.tournament?.awarded && !raced
  const isNow = !!getNow('match', match.id)
  const label = statusLabel(match, status, awarded, isNow)
  const state = aborted && match.status !== 'draft' ? 'Avbrutt' : label
  const active = status === 'in_progress' && !aborted
  const dense =
    data.sectors * data.laps > denseSegments || data.laps > denseLaps
  return (
    <main className='broadcast' data-status={stopped ? 'stopped' : status}>
      <Backdrop track={track} />
      <header>
        <div className='logo' role='img' aria-label='Chugmania' />
        <div className='corner'>
          {(active || error) && (
            <span className='flex items-center justify-end gap-2'>
              {running && !error && (
                <i className='size-2 rounded-full bg-primary motion-safe:animate-pulse' />
              )}
              {error ? retrying : state}
            </span>
          )}
          <div className='controls'>
            {canEdit && (
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={loc.no.match.edit}
                onClick={() => openMatch(match)}>
                <Pencil />
              </Button>
            )}
            {document.fullscreenEnabled && (
              <Button
                variant='ghost'
                size='icon-sm'
                aria-label={full ? 'Lukk fullskjerm' : 'Fullskjerm'}
                onClick={() =>
                  void (full
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen())
                }>
                {full ? <Minimize /> : <Maximize />}
              </Button>
            )}
            <Button asChild variant='ghost' size='icon-sm'>
              <Link to={back} replace onClick={close} aria-label='Lukk'>
                <X />
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <div className='stage'>
        <Centre
          track={track}
          state={active ? undefined : state}
          time={(running || stopped) && !finished ? elapsed : null}
          gap={gap}
        />
        {racers.map(racer => (
          <Lane
            key={racer.side}
            racer={racer}
            leader={leader}
            finished={finished}
            bestTime={bestTime}
          />
        ))}
      </div>
      <div className={dense ? 'raceBars dense' : 'raceBars'}>
        {racers.map(racer => (
          <RaceBar
            key={racer.side}
            racer={racer}
            rival={racers[1 - racer.side]}
            best={best}
            bestLap={bestLap}
            bestChug={bestChug}
          />
        ))}
      </div>
      <div className='legend'>
        <span>Sektortid</span>
        <span>Personlig beste</span>
        <span>Beste sektor</span>
      </div>
    </main>
  )
}
