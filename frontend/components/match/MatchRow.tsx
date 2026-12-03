import { useData } from '@/contexts/DataContext'
import { useMatch } from '@/hooks/useMatch'
import loc from '@common/locale/locales'
import { getTrackName } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getChugBest, getLapBest, type BestKind } from '@common/utils/bests'
import { formatTime } from '@common/utils/time'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { CalendarIcon } from '@heroicons/react/24/solid'
import { ClipboardClock, FilePenLine, Timer } from 'lucide-react'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'
import { NameCellPart } from '../timeentries/TimeEntryRow'
import { Badge } from '../ui/badge'
import { Label } from '../ui/label'
import type { MatchProps } from './MatchProps'

export default function MatchRow({
  className,
  item: match,
  hideTrack,
  children,
  ...rest
}: Readonly<MatchProps>) {
  const { users, tracks, sessions, bests } = useData()
  const { canSetResult, toggleWinner } = useMatch(match)
  const user1 = users?.find(u => u.id === match.user1)
  const user2 = users?.find(u => u.id === match.user2)
  const track = tracks?.find(t => t.id === match.track)
  const session = sessions?.find(s => s.id === match.session)

  const isCancelled = match.status === 'cancelled' && !match.tournament?.awarded
  const isCompleted =
    match.status === 'completed' || !!match.tournament?.awarded
  const isPlanned = match.status === 'planned'
  const lapBest = (seat: 'user1' | 'user2') => {
    if (!bests || match.finished?.[seat] === false) return undefined
    return getLapBest(
      bests,
      match[seat],
      match.track,
      match[`${seat}DurationMs`],
      match.status
    )
  }
  const chugBest = (user: string | null, duration: number | null) =>
    bests && getChugBest(bests, user, duration, match.status)

  return (
    <div
      className={twMerge(
        'group relative flex cursor-pointer items-center justify-between rounded-sm p-2 transition-colors',
        isCancelled && 'text-muted-foreground opacity-33',
        className
      )}
      {...rest}>
      <div className='mt-1 grid w-full grid-cols-1 items-center gap-1 sm:grid-cols-2'>
        <div
          className={twMerge(
            'flex w-full items-center justify-center gap-2',
            isCancelled && 'line-through'
          )}>
          <UserCell
            className='min-w-0 flex-1 text-right'
            user={user1}
            duration={match.user1DurationMs}
            lapBest={lapBest('user1')}
            chugBest={chugBest(match.user1, match.user1ChugDurationMs)}
            slotLabel={match.tournament?.slot1}
            isWinner={!!match.winner && match.winner === match.user1}
            onClick={() => user1 && toggleWinner(user1.id)}
            disabled={
              !canSetResult || isCancelled || match.status !== 'planned'
            }
            isCancelled={isCancelled}
            isCompleted={isCompleted}
          />

          <span
            className={twMerge(
              'mb-1 font-kh-interface text-sm font-black text-muted-foreground/50',
              isCancelled && 'line-through'
            )}>
            {match.status === 'draft' && (
              <FilePenLine aria-label='Utkast' className='mx-auto size-4' />
            )}
            {match.status === 'in_progress' && (
              <Timer
                aria-label={loc.no.common.status.in_progress}
                className='mx-auto size-4'
              />
            )}
            {isPlanned && (
              <ClipboardClock
                aria-label='Planlagt'
                className='mx-auto size-4'
              />
            )}
            {loc.no.match.vs}
          </span>

          <UserCell
            className='min-w-0 flex-1'
            user={user2}
            duration={match.user2DurationMs}
            lapBest={lapBest('user2')}
            chugBest={chugBest(match.user2, match.user2ChugDurationMs)}
            slotLabel={match.tournament?.slot2}
            isWinner={!!match.winner && match.winner === match.user2}
            onClick={() => user2 && toggleWinner(user2.id)}
            disabled={
              !canSetResult || isCancelled || match.status !== 'planned'
            }
            isCancelled={isCancelled}
            isCompleted={isCompleted}
          />
        </div>

        <div
          className={twMerge(
            'flex min-w-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 sm:justify-start',
            (!track || hideTrack) && !session && !match.stage && 'hidden'
          )}>
          {track && !hideTrack && (
            <div className='max-w-full min-w-0'>
              <span
                title={getTrackName(track)}
                className={twMerge(
                  'block truncate font-kh-interface tabular-nums',
                  isCancelled && 'line-through'
                )}>
                <span className='mr-1 text-primary'>#</span>
                {getTrackName(track)}
              </span>
            </div>
          )}

          {session && (
            <div className='flex max-w-full min-w-0 items-center gap-1 text-muted-foreground'>
              <CalendarIcon className='size-3 shrink-0' />
              <Label
                className={twMerge(
                  'min-w-0 truncate text-xs',
                  isCancelled && 'line-through'
                )}>
                {session.name}
              </Label>
            </div>
          )}

          {match.stage && (
            <Badge
              variant='outline'
              className={twMerge(
                'text-muted-foreground',
                isCancelled && 'line-through'
              )}>
              {match.tournament?.label ?? stageName(match.stage)}
            </Badge>
          )}
        </div>
      </div>
      {children}

      {match.tournament?.awarded && <Badge>{loc.no.tournament.awarded}</Badge>}
      {isInactiveFinalReset(match) && isPlanned && (
        <Badge>{loc.no.tournament.conditional}</Badge>
      )}
      {!isInactiveFinalReset(match) && (
        <NowButton
          kind='match'
          entry={match}
          subject={`${shortName(user1, match.tournament?.slot1)} ${loc.no.match.vs} ${shortName(user2, match.tournament?.slot2)}`}
        />
      )}
    </div>
  )
}

function shortName(user: UserInfo | undefined, slotLabel?: string): string {
  return (
    user?.shortName ??
    user?.lastName ??
    user?.firstName ??
    (slotLabel || loc.no.match.unknownUser)
  )
}

function UserCell({
  user,
  slotLabel,
  duration,
  isWinner,
  onClick,
  disabled,
  isCancelled,
  isCompleted,
  lapBest,
  chugBest,
  className,
  ...props
}: Readonly<
  {
    user: UserInfo | undefined
    isWinner: boolean
    onClick?: () => void
    duration: number | null
    slotLabel?: string
    disabled?: boolean
    isCancelled: boolean
    isCompleted: boolean
    lapBest?: BestKind
    chugBest?: BestKind
  } & ComponentProps<'div'>
>) {
  return (
    <div
      className={twMerge(
        'rounded-sm px-1 py-1',
        className,
        bestRowClassName(lapBest)
      )}
      {...props}>
      <button
        type='button'
        disabled={disabled}
        onClick={e => {
          e.stopPropagation()
          onClick?.()
        }}
        className={twMerge(
          'border-b-2 border-transparent px-1 transition-all',
          !isCancelled &&
            !isCompleted &&
            user &&
            'hover:border-b-2 hover:border-primary',
          !isWinner && isCompleted && 'text-muted-foreground',
          isWinner && 'border-primary',
          !user && 'text-muted-foreground opacity-50',
          disabled && 'pointer-events-none',
          isCancelled && 'line-through'
        )}>
        <NameCellPart
          name={
            user?.shortName ??
            user?.lastName ??
            user?.firstName ??
            (slotLabel || loc.no.match.unknownUser)
          }
        />
      </button>
      {duration !== null && (
        <div className='font-kh-interface text-sm tabular-nums'>
          {formatTime(duration)}
        </div>
      )}
      <BestChugIcon kind={chugBest} className='mx-1 inline-flex' />
    </div>
  )
}
