import { Button } from '@/components/ui/button'
import { useData } from '@/contexts/DataContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useMatch } from '@/hooks/useMatch'
import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { getUserFullName } from '@common/models/user'
import { formatTime } from '@common/utils/time'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { twMerge } from 'tailwind-merge'
import NowBadge from '../now/NowBadge'
import NowButton from '../now/NowButton'
import EntryRow from '../row/EntryRow'
import { NameCellPart } from '../timeentries/TimeEntryRow'
import { TrackRow } from '../track/TrackRow'
import { Badge } from '../ui/badge'
import type { MatchProps } from './MatchProps'
import SwapSeatsButton from './SwapSeatsButton'

export default function MatchCard({
  item: match,
  className,
  hideTrack,
  children,
  ...props
}: Readonly<MatchProps>) {
  const { users, tracks } = useData()
  const { canSetResult, chooseWinner, swapSeats, actionsDisabled } =
    useMatch(match)
  const now = useActiveEntries().getNow('match', match.id)
  const user1 = users?.find(user => user.id === match.user1)
  const user2 = users?.find(user => user.id === match.user2)
  const track =
    match.track === null
      ? null
      : tracks?.find(track => track.id === match.track)
  const isCancelled = match.status === 'cancelled' && !match.tournament?.awarded
  const isCompleted =
    match.status === 'completed' || !!match.tournament?.awarded
  const canChooseWinner =
    canSetResult && !actionsDisabled && match.status === 'planned'
  const showTrack = track !== undefined && !hideTrack
  const name = (user: UserInfo | undefined, slot: string | undefined) =>
    user ? displayName(user) : slot || loc.no.match.unknownUser

  function renderPlayer(side: 1 | 2, user: UserInfo | undefined) {
    const slotLabel = match.tournament?.[side === 1 ? 'slot1' : 'slot2']
    const duration = side === 1 ? match.user1DurationMs : match.user2DurationMs
    const isWinner = !!match.winner && match.winner === user?.id
    return (
      <div className={twMerge('min-w-0 flex-1', side === 1 && 'text-right')}>
        <Button
          variant='ghost'
          data-action='winner-action'
          type='button'
          disabled={!canChooseWinner}
          onClick={() => user && chooseWinner(user.id)}
          className={twMerge(
            'max-w-full border-b-2 border-transparent px-1 [text-align:inherit] transition-all',
            canChooseWinner && 'hover:border-primary',
            !isWinner && isCompleted && 'text-muted-foreground',
            isWinner && 'border-primary',
            !user && 'text-muted-foreground opacity-50',
            !canChooseWinner && 'pointer-events-none',
            isCancelled && 'line-through'
          )}>
          <NameCellPart
            name={name(user, slotLabel)}
            className='overflow-visible text-2xl wrap-break-word whitespace-normal desktop:text-4xl'
          />
        </Button>
        {duration !== null && (
          <div className='font-kh-interface text-sm tabular-nums'>
            {formatTime(duration)}
          </div>
        )}
        {user && slotLabel && (
          <p className='mt-2 text-sm text-muted-foreground'>{slotLabel}</p>
        )}
      </div>
    )
  }

  const subject = `${name(user1, match.tournament?.slot1)} ${loc.no.match.vs} ${name(user2, match.tournament?.slot2)}`
  return (
    <EntryRow
      label={subject}
      className={twMerge(
        'group relative flex cursor-pointer flex-col gap-3 rounded-sm p-3 transition-colors sm:p-4',
        isCancelled && 'text-muted-foreground opacity-33',
        className,
        now &&
          'border border-l-2 border-primary/20 border-l-primary bg-live-card hover:bg-primary/8'
      )}
      {...props}>
      <div className='flex items-center gap-2'>
        {now && <NowBadge now={now} />}
        {match.stage && (
          <Badge variant='outline' className='text-muted-foreground'>
            {match.tournament?.label ?? stageName(match.stage)}
          </Badge>
        )}
        {match.tournament?.awarded && (
          <Badge>{loc.no.tournament.awarded}</Badge>
        )}
        {isInactiveFinalReset(match) && match.status === 'planned' && (
          <Badge>{loc.no.tournament.conditional}</Badge>
        )}
        <span className='mr-auto' />
        {!isInactiveFinalReset(match) && (
          <NowButton kind='match' entry={match} subject={subject} />
        )}
      </div>
      <div className='flex flex-1 items-start gap-4 py-8 desktop:py-12'>
        {renderPlayer(1, user1)}
        <div className='flex flex-col items-center gap-1'>
          <span className='mb-1 font-kh-interface text-2xl font-black text-primary'>
            {loc.no.match.vs}
          </span>
          {canSetResult && (
            <SwapSeatsButton
              disabled={actionsDisabled}
              className='disabled:pointer-events-auto'
              onClick={swapSeats}
            />
          )}
        </div>
        {renderPlayer(2, user2)}
      </div>
      {(showTrack || match.duration !== null || match.comment) && (
        <div className='flex flex-col gap-3 border-t border-primary/20 pt-3'>
          {showTrack && <TrackRow item={track} className='p-0' />}
          {(match.duration !== null || match.comment) && (
            <dl className='grid gap-3 sm:grid-cols-2'>
              {match.duration !== null && (
                <div>
                  <dt className='text-sm text-muted-foreground'>
                    {loc.no.match.duration}
                  </dt>
                  <dd className='font-kh-interface text-xl tabular-nums'>
                    {formatTime(match.duration)}
                  </dd>
                </div>
              )}
              {match.comment && (
                <div>
                  <dt className='text-sm text-muted-foreground'>
                    {loc.no.match.form.comment}
                  </dt>
                  <dd className='wrap-break-word whitespace-pre-wrap'>
                    {match.comment}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      )}
      {children}
    </EntryRow>
  )
}

function displayName(user: UserInfo): string {
  return user.shortName ?? getUserFullName(user)
}
