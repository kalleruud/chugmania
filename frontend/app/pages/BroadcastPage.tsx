import ConfirmationButton from '@/components/ConfirmationButton'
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
import { useBroadcast } from '@/hooks/useBroadcast'
import { useMatch } from '@/hooks/useMatch'
import { clock, race, type Racer } from '@/lib/broadcast'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { getTrackName } from '@common/models/track'
import { isInactiveFinalReset } from '@common/utils/tournament'
import { ArrowLeftRight, Maximize, Minimize, Pencil, X } from 'lucide-react'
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
        {racer.short}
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
            if (value === null) color = 'white'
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
  return (
    <section data-rank={rank} className='lane'>
      <div className='identity'>
        <div className='names'>
          <h1
            className='signature font-northwell text-primary normal-case'
            style={{
              fontSize: `min(var(--signature-max),${65 / Math.max(1, name.length)}vw)`,
            }}>
            {name || ' '}
          </h1>
          <h1
            className='driver font-f1 uppercase'
            style={{
              fontSize: `min(var(--driver-max),${40 / Math.max(1, surname.length)}vw)`,
            }}>
            {surname || ' '}
          </h1>
        </div>
      </div>
      {(finished || time !== null) && (
        <div className='instrument'>
          {finished && rank && (
            <div className='standing'>
              <span>P</span>
              {rank}
            </div>
          )}
          <div className={cn('timer', tone(time, bestTime))}>{clock(time)}</div>
        </div>
      )}
    </section>
  )
}

const denseSegments = 28
const denseLaps = 3

function Centre({ match, gap }: { match: Match; gap: number }) {
  const { canSetResult, swapSeats } = useMatch(match)
  return (
    <div className='centre'>
      {gap > 0 && (
        <div className='gap'>+{(Math.floor(gap) / 1000).toFixed(3)} s</div>
      )}
      {canSetResult && (
        <ConfirmationButton
          variant='outline'
          size='sm'
          title={loc.no.match.swapSeats}
          onClick={swapSeats}>
          <ArrowLeftRight />
          {loc.no.match.swapSeats}
        </ConfirmationButton>
      )}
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

function statusLabel(match: Match, shown: Match['status'], awarded: boolean) {
  if (awarded) return loc.no.tournament.awarded
  if (match.status === 'draft') return loc.no.common.status.draft
  if (match.status === 'planned' && isInactiveFinalReset(match))
    return loc.no.tournament.conditional
  return loc.no.common.status[shown]
}

export default function BroadcastPage() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { matches, users, tracks, isLoadingData } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const { openMatch } = useTimeEntryInput()
  const found = matches?.find(item => item.id === id)
  const { data, elapsed, error, offline } = useBroadcast(found)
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
  if (!match || !data)
    return (
      <main className='grid min-h-dvh place-items-center'>
        <Empty className='m-safe-or-4 max-w-2xl border border-dashed'>
          <EmptyHeader>
            <EmptyTitle>
              {match ? 'Kunne ikke hente tidene' : 'Fant ikke kampen'}
            </EmptyTitle>
            {match && <EmptyDescription>{retrying}</EmptyDescription>}
          </EmptyHeader>
          <EmptyContent>
            <Button variant='outline' asChild>
              <Link to={back} replace onClick={close}>
                Lukk
              </Link>
            </Button>
          </EmptyContent>
        </Empty>
      </main>
    )
  const canEdit =
    isLoggedIn && loggedInUser.role !== 'user' && !match.tournament?.readOnly
  const track = tracks.find(t => t.id === match.track)
  const {
    racers,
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
  const label = statusLabel(match, status, awarded)
  let heading = label
  if (aborted && match.status !== 'draft') heading = 'Avbrutt'
  if (error) heading = retrying
  const dense =
    data.sectors * data.laps > denseSegments || data.laps > denseLaps
  return (
    <main className='broadcast' data-status={stopped ? 'stopped' : status}>
      <header>
        <img src='/cm.svg' alt='Chugmania' />
        <div className='corner'>
          <span className='flex items-center justify-end gap-2'>
            {running && !error && (
              <i className='size-2 rounded-full bg-primary motion-safe:animate-pulse' />
            )}
            {heading}
          </span>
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
        <div className='spine'>
          <Centre
            match={match}
            gap={Math.max(0, ...racers.map(racer => racer.gap))}
          />
          <span>{track ? getTrackName(track) : 'Ukjent bane'}</span>
        </div>
        {racers.map(racer => (
          <Lane
            key={racer.side}
            racer={racer}
            leader={leader}
            finished={finished && !awarded}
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
