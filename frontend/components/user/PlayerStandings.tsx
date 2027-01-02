import NoItems from '@/components/NoItems'
import { ItemGroup } from '@/components/ui/item'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '../ui/button'
import Podium from './Podium'
import UserRow from './UserRow'

function RankChange({ change }: Readonly<{ change: number | null }>) {
  if (change === null)
    return (
      <span title='Ny spiller'>
        <span className='sr-only'>Ny spiller</span>
        <span
          aria-hidden='true'
          className='block size-2 rounded-full bg-notice'
        />
      </span>
    )
  if (!change) return null
  const label = change > 0 ? `Opp ${change}` : `Ned ${-change}`
  return (
    <span title={label}>
      <span className='sr-only'>{label}</span>
      <span aria-hidden='true' className='inline-flex items-center gap-1'>
        <span className={change > 0 ? 'text-up' : 'text-destructive'}>
          {change > 0 ? '▲' : '▼'}
        </span>
        {Math.abs(change)}
      </span>
    </span>
  )
}

export default function PlayerStandings({
  users,
  compact,
}: Readonly<{ users: UserInfo[]; compact?: boolean }>) {
  const [limit, setLimit] = useState(20)
  const { rankings, matches, sessions } = useData()
  const records = useMemo(() => {
    const wins = new Map<string, number>()
    const losses = new Map<string, number>()
    const activeSessions = new Set(sessions?.map(s => s.id))
    for (const { status, user1, user2, winner, session } of matches ?? []) {
      if (
        status !== 'completed' ||
        (session && !activeSessions.has(session)) ||
        !user1 ||
        !user2 ||
        (winner !== user1 && winner !== user2)
      )
        continue
      const loser = winner === user1 ? user2 : user1
      wins.set(winner, (wins.get(winner) ?? 0) + 1)
      losses.set(loser, (losses.get(loser) ?? 0) + 1)
    }
    return { wins, losses }
  }, [matches, sessions])
  if (!rankings) return null
  if (!users.length) return <NoItems />
  const byUser = new Map(rankings.map(r => [r.user, r]))
  const record = (user: string) => (
    <span title='Seire–tap'>
      <span className='sr-only'>Seire–tap: </span>
      {records.wins.get(user) ?? 0}–{records.losses.get(user) ?? 0}
    </span>
  )
  const podium = users.slice(0, 3).flatMap(user => {
    const standing = byUser.get(user.id)
    if (!standing) return []
    return [
      {
        user,
        rank: standing.ranking,
        detail: (
          <span className='flex flex-col items-end'>
            <span className='flex items-center gap-1'>
              {standing.totalRating.toFixed()}
            </span>
            <span className='flex items-center gap-2 text-sm font-normal text-muted-foreground'>
              <RankChange change={standing.recentChange} />
              {record(user.id)}
            </span>
          </span>
        ),
      },
    ]
  })
  const rest = users.slice(podium.length, limit)
  return (
    <div className='flex flex-col gap-4'>
      <Podium entries={podium} compact={compact} />
      {rest.length > 0 && (
        <div className='desktop:columns-2 desktop:gap-4'>
          <ItemGroup className='standings-list block'>
            {rest.map(user => {
              const standing = byUser.get(user.id)
              return (
                <div
                  role='listitem'
                  key={user.id}
                  className='break-inside-avoid'>
                  <UserRow
                    item={user}
                    rank={standing?.ranking}
                    className='min-h-13 px-4 py-2'
                    trailing={
                      <div className='flex items-center gap-3 text-sm font-semibold tabular-nums'>
                        {standing && (
                          <RankChange change={standing.recentChange} />
                        )}
                        <div className='metric flex min-w-10 flex-row-reverse items-center gap-3 text-right text-base'>
                          <div>{standing?.totalRating.toFixed() ?? '—'}</div>
                          <div className='hidden text-sm font-normal text-muted-foreground desktop:block'>
                            {record(user.id)}
                          </div>
                        </div>
                      </div>
                    }
                  />
                </div>
              )
            })}
          </ItemGroup>
        </div>
      )}
      {users.length > limit && (
        <Button
          variant='ghost'
          className='w-fit text-muted-foreground'
          onClick={() => setLimit(limit + 20)}>
          <ChevronDown data-icon='inline-start' />
          {loc.no.common.showMore}
        </Button>
      )}
    </div>
  )
}
