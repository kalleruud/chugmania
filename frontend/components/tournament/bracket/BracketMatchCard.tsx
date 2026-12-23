import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import loc from '@common/locale/locales'
import { getTrackName } from '@common/models/track'
import { getUserFullName } from '@common/models/user'
import { getWinnerDuration } from '@common/utils/bests'
import { formatTime } from '@common/utils/time'
import { isInactiveFinalReset } from '@common/utils/tournament'
import { use } from 'react'
import { twMerge } from 'tailwind-merge'
import MatchStartTime from '../../match/MatchStartTime'
import NowButton from '../../now/NowButton'
import { NameCellPart } from '../../timeentries/TimeEntryRow'
import { CARD, type BracketMatch } from './bracketLayout'
import { HighlightedPlayerContext } from './HighlightedPlayerContext'

export default function BracketMatchCard({
  match,
  destination,
}: Readonly<{ match: BracketMatch; destination?: string }>) {
  const { tracks } = useData()
  const { openMatch } = useTimeEntryInput()
  const { player } = use(HighlightedPlayerContext)
  const now = useActiveEntries().getNow('match', match.id)
  const track = tracks?.find(track => track.id === match.track)
  const { label, slot1, slot2, awarded, readOnly } = match.tournament
  const isConditional = isInactiveFinalReset(match)
  const isCancelled = match.status === 'cancelled' && !awarded
  const isOnPath =
    player !== null && (match.user1 === player || match.user2 === player)

  return (
    <div className='group/card pointer-events-auto relative'>
      <button
        type='button'
        aria-disabled={readOnly}
        onClick={() => {
          if (!readOnly) openMatch(match)
        }}
        style={{ height: CARD.height }}
        className={twMerge(
          'flex w-full flex-col overflow-hidden rounded-sm border bg-background-secondary text-left transition',
          !readOnly && !isOnPath && 'hover:border-foreground/40',
          readOnly && 'hover:cursor-default',
          isConditional && 'border-dashed bg-background',
          (isCancelled || (player && !isOnPath)) && 'opacity-40',
          (now || isOnPath) && 'border-primary'
        )}>
        <span className='flex h-6 w-full flex-none items-center gap-1.5 border-b px-2 font-kh-interface text-xs text-muted-foreground tabular-nums'>
          {now && (
            <span className='size-1.5 flex-none animate-pulse rounded-full bg-primary' />
          )}
          <span className={now ? 'text-foreground' : undefined}>{label}</span>
          {destination && <span className='ml-1 truncate'>{destination}</span>}
          <span className='ml-auto' />
          {match.status === 'planned' && !isConditional && (
            <MatchStartTime match={match} className='text-xs' />
          )}
          <span className='truncate'>
            {isConditional && !isCancelled && loc.no.tournament.conditional}
            {!isConditional && awarded && loc.no.tournament.awarded}
            {!isConditional && !awarded && track && (
              <>
                <span className='mr-0.5 text-primary'>#</span>
                {getTrackName(track)}
              </>
            )}
          </span>
        </span>
        <Seat match={match} user={match.user1} slot={slot1} />
        <Seat match={match} user={match.user2} slot={slot2} />
      </button>
      {!isConditional && (
        <NowButton
          kind='match'
          entry={match}
          subject={label}
          className='absolute right-0 bottom-2 my-0 sm:bottom-3.5'
        />
      )}
    </div>
  )
}

function Seat({
  match,
  user: userId,
  slot,
}: Readonly<{ match: BracketMatch; user: string | null; slot: string }>) {
  const { users } = useData()
  const { setPlayer } = use(HighlightedPlayerContext)
  const user = users?.find(user => user.id === userId)
  const isWinner = !!userId && match.winner === userId
  const duration = getWinnerDuration(match, userId)

  return (
    <span
      onPointerEnter={event => {
        if (event.pointerType === 'mouse') setPlayer(userId)
      }}
      onPointerLeave={() => setPlayer(null)}
      className={twMerge(
        'flex w-full min-w-0 flex-1 items-center gap-2 border-l-3 border-transparent px-2 text-sm group-has-data-now-pin/card:pr-11',
        isWinner && 'border-primary bg-foreground/5',
        !!match.winner && !isWinner && 'text-muted-foreground'
      )}>
      {user ? (
        <NameCellPart name={user.shortName ?? getUserFullName(user)} />
      ) : (
        <span className='truncate font-kh-interface text-xs text-muted-foreground'>
          {slot || loc.no.match.unknownUser}
        </span>
      )}
      {duration !== null && (
        <span className='ml-auto font-kh-interface text-xs tabular-nums'>
          {formatTime(duration)}
        </span>
      )}
    </span>
  )
}
