import { Card } from '@/components/ui/card'
import { useData } from '@/contexts/DataContext'
import { useSessionActivity } from '@/hooks/useSessionActivity'
import loc from '@common/locale/locales'
import type { SessionWithSignups } from '@common/models/session'
import { Radio } from 'lucide-react'
import { Fragment } from 'react'
import { twMerge } from 'tailwind-merge'
import MatchCard from '../match/MatchCard'
import MatchRow from '../match/MatchRow'
import { PageHeader, PageSubheader } from '../PageHeader'
import TimeEntryCard from '../timeentries/TimeEntryCard'
import TimeEntryRow from '../timeentries/TimeEntryRow'
import TournamentPace from '../tournament/TournamentPace'
import TournamentProgress from '../tournament/TournamentProgress'
import { TrackRow } from '../track/TrackRow'

type ActiveEntryPanelProps = {
  session: SessionWithSignups
  embedded?: boolean
  className?: string
}

export default function ActiveEntryPanel({
  className,
  session,
  embedded,
}: Readonly<ActiveEntryPanelProps>) {
  const { tracks } = useData()
  const {
    queue,
    tournament,
    ownMatch: ownNext,
    onOpen,
  } = useSessionActivity(session.id)
  if (!queue?.now) return null

  function trackHeader(track: string | null) {
    const item = tracks?.find(t => t.id === track)
    return item && <TrackRow item={item} compact className='px-4' />
  }
  const nowTrack = queue.now.entry.track
  const next = queue.next.slice(0, 2)
  const isListed = next.some(({ entry }) => entry.id === ownNext?.id)

  return (
    <section
      data-now-panel={session.id}
      tabIndex={-1}
      aria-label={`${loc.no.activeEntry.live}: ${session.name}`}
      className={twMerge('flex flex-col gap-2 outline-none', className)}>
      {!embedded && (
        <PageHeader
          title={loc.no.activeEntry.live}
          description={session.name}
          to={'/sessions/' + session.id}
          icon={
            <Radio className='size-6 text-primary motion-safe:animate-pulse' />
          }
        />
      )}
      <div className='grid min-w-0 gap-2 desktop:grid-cols-2'>
        {queue.now.kind === 'match' ? (
          <MatchCard item={queue.now.entry} onClick={onOpen(queue.now)} />
        ) : (
          <TimeEntryCard item={queue.now.entry} onClick={onOpen(queue.now)} />
        )}

        <div className='grid min-w-0 content-start gap-2'>
          {tournament ? (
            <TournamentProgress details={tournament} live />
          ) : (
            <TournamentPace session={session.id} />
          )}
          {next.length > 0 && (
            <Card className='gap-0 divide-y py-0 [&>div]:px-4'>
              <PageSubheader title={loc.no.activeEntry.next} />
              {next.map((queued, i) =>
                queued.kind === 'match' ? (
                  <Fragment key={queued.entry.id}>
                    {queued.entry.track !==
                      (i ? next[i - 1].entry.track : nowTrack) &&
                      trackHeader(queued.entry.track)}
                    <MatchRow
                      item={queued.entry}
                      compact={!!queued.entry.tournament}
                      className='bg-card px-4 py-3'
                      onClick={onOpen(queued)}
                    />
                  </Fragment>
                ) : (
                  <TimeEntryRow
                    key={queued.entry.id}
                    item={queued.entry}
                    className='bg-card px-4 py-3'
                    onClick={onOpen(queued)}
                    showTrack
                  />
                )
              )}
            </Card>
          )}

          {ownNext && !isListed && (
            <Card className='gap-0 divide-y py-0 [&>div]:px-4'>
              <PageSubheader title={loc.no.activeEntry.ownNext} />
              {trackHeader(ownNext.track)}
              <MatchRow
                item={ownNext}
                compact
                className='bg-card px-4 py-3'
                onClick={onOpen({
                  kind: 'match',
                  entry: ownNext,
                  source: 'tournament',
                })}
              />
            </Card>
          )}
        </div>
      </div>
    </section>
  )
}
