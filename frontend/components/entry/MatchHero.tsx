import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import type { Match } from '@common/models/match'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { Trophy } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import MatchOdds from '../match/MatchOdds'
import { FitText, HeroChug, HeroTime } from './EntryHero'

export default function MatchHero({ match }: Readonly<{ match: Match }>) {
  const { users } = useData()
  const isCompleted =
    match.status === 'completed' || !!match.tournament?.awarded
  const status = match.tournament?.awarded ? 'completed' : match.status
  const seats = [
    {
      user: users?.find(u => u.id === match.user1),
      slot: match.tournament?.slot1,
      duration: match.user1DurationMs,
      chug: match.user1ChugDurationMs,
      odds: match.odds?.user1,
    },
    {
      user: users?.find(u => u.id === match.user2),
      slot: match.tournament?.slot2,
      duration: match.user2DurationMs,
      chug: match.user2ChugDurationMs,
      odds: match.odds?.user2,
    },
  ]
  const winner = (user: UserInfo | undefined) =>
    !!user && !!match.winner && match.winner === user.id

  return (
    <div className='grid gap-[4vh] md:grid-cols-[1fr_auto_1fr] md:items-center md:gap-[3vw]'>
      <MatchSeat
        {...seats[0]}
        status={status}
        isWinner={winner(seats[0].user)}
        isLoser={isCompleted && !winner(seats[0].user)}
        className='md:items-end md:text-right'
      />
      <span className='font-f1-italic self-center text-[min(10vh,4rem)] leading-none font-black text-primary md:text-[min(14vh,8rem)]'>
        {loc.no.match.vs}
      </span>
      <MatchSeat
        {...seats[1]}
        status={status}
        isWinner={winner(seats[1].user)}
        isLoser={isCompleted && !winner(seats[1].user)}
      />
    </div>
  )
}

function MatchSeat({
  user,
  slot,
  duration,
  chug,
  odds,
  status,
  isWinner,
  isLoser,
  className,
}: Readonly<{
  user: UserInfo | undefined
  slot: string | undefined
  duration: number | null
  chug: number | null
  odds: number | undefined
  status: EntryStatus
  isWinner: boolean
  isLoser: boolean
  className?: string
}>) {
  const name = user
    ? (user.shortName ?? user.lastName ?? user.firstName)
    : slot || loc.no.match.unknownUser
  return (
    <div
      className={twMerge(
        'flex min-w-0 flex-col gap-[1vh] transition-opacity',
        isLoser && 'opacity-45',
        className
      )}>
      <span
        className={twMerge(
          'font-f1-bold flex min-h-6 items-center gap-2 truncate text-sm tracking-widest text-muted-foreground uppercase sm:text-lg',
          isWinner && 'text-primary'
        )}>
        {isWinner && <Trophy className='size-4 shrink-0 sm:size-5' />}
        {[user && getUserFullName(user), user && slot]
          .filter(Boolean)
          .join(' · ')}
      </span>
      <FitText
        length={Math.max(name.length, 4)}
        max='22vh'
        ratio={118}
        className={twMerge(
          'font-f1-black uppercase',
          !user && 'text-muted-foreground'
        )}>
        {name}
      </FitText>
      <HeroTime
        duration={duration}
        status={status}
        max='13vh'
        className={twMerge(isWinner && 'text-primary')}
      />
      <HeroChug durationMs={chug} className='text-[min(3.5vh,1.75rem)]' />
      <MatchOdds odds={odds} className='text-[min(3vh,1.5rem)]' />
    </div>
  )
}
