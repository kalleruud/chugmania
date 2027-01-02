import { Button } from '@/components/ui/button'
import { useData } from '@/contexts/DataContext'
import { useSchedule } from '@/hooks/useSchedule'
import { useSessionActivity } from '@/hooks/useSessionActivity'
import { shortName } from '@/lib/lookup-utils'
import type { QueuedEntry } from '@common/models/activeEntry'
import { getTrackName } from '@common/models/track'
import { formatTimeOnly, isOngoing } from '@common/utils/date'
import { Calendar, Clock, Swords, Timer } from 'lucide-react'
import { Link, useMatch } from 'react-router'

export default function LiveShortcuts({
  userId,
}: Readonly<{ userId: string }>) {
  const { sessions, activeEntryQueues, users, tracks } = useData()
  const route = useMatch('/sessions/:id/*')
  const active = sessions?.filter(
    s => activeEntryQueues.has(s.id) && isOngoing(s)
  )
  const session =
    active?.find(s => s.id === route?.params.id) ??
    active?.find(s => activeEntryQueues.get(s.id)?.now) ??
    active?.[0]
  const schedule = useSchedule(session?.id ?? null)
  const { queue, ownMatch, onOpen } = useSessionActivity(session?.id)
  if (!session || !queue) return null
  const { now } = queue
  const player = (id: string | null, slot?: string) =>
    shortName(
      users?.find(u => u.id === id),
      slot
    )
  function label(queued: QueuedEntry) {
    if (queued.kind === 'match') {
      const { user1, user2, tournament } = queued.entry
      return (
        player(user1, tournament?.slot1) +
        ' vs ' +
        player(user2, tournament?.slot2)
      )
    }
    const track = tracks?.find(t => t.id === queued.entry.track)
    return (
      player(queued.entry.user) + (track ? ' · ' + getTrackName(track) : '')
    )
  }
  let next = queue.next.find(q =>
    q.kind === 'match'
      ? q.entry.user1 === userId || q.entry.user2 === userId
      : q.entry.user === userId
  )
  if (!next && ownMatch)
    next = { kind: 'match', entry: ownMatch, source: 'tournament' }
  const start = next?.kind === 'match' && schedule?.getStart(next.entry.id)
  const estimate = start ? formatTimeOnly(new Date(start)) : undefined
  function nextLabel(next: QueuedEntry) {
    if (next.kind === 'match')
      return next.entry.tournament?.label || label(next)
    const track = tracks?.find(t => t.id === next.entry.track)
    return track ? getTrackName(track) : 'Rundetid'
  }
  const current = now ? label(now) : ''
  const upcoming = next && nextLabel(next)
  return (
    <nav
      aria-label='Aktiv session'
      className='flex min-w-0 gap-2 max-desktop:order-last max-desktop:w-full max-desktop:pb-3 desktop:flex-1 max-[380px]:[&_svg]:hidden [&>*]:min-w-0 [&>*]:shrink max-desktop:[&>*]:flex-1 max-sm:[&>*]:gap-1 max-sm:[&>*]:text-[13px] max-sm:[&>*]:has-[>svg]:px-1'>
      <Button asChild size='sm' variant='outline'>
        <Link to={'/sessions/' + session.id} title={session.name}>
          <Calendar />
          <span className='truncate'>{session.name}</span>
        </Link>
      </Button>
      {now && (
        <Button
          size='sm'
          variant='outline'
          title={'Nå · ' + current}
          onClick={onOpen(now)}>
          {now.kind === 'match' ? <Swords /> : <Timer />}
          <span className='truncate'>
            <span className='max-sm:sr-only'>Nå · </span>
            {current}
          </span>
        </Button>
      )}
      {next && (
        <Button
          size='sm'
          variant='outline'
          title={'Din neste · ' + label(next)}
          onClick={onOpen(next)}>
          <Clock />
          <span className='truncate'>
            Din<span className='max-sm:sr-only'> neste</span> ·{' '}
            {estimate && <span className='max-sm:sr-only'>{upcoming} · </span>}
            {estimate ?? upcoming}
          </span>
        </Button>
      )}
    </nav>
  )
}
