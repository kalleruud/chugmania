import { Empty } from '@/components/ui/empty'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { Award } from 'lucide-react'
import { useMemo } from 'react'
import Podium from './Podium'
import UserRow from './UserRow'

function RankChange({ change }: Readonly<{ change: number | null }>) {
  if (change === null)
    return (
      <span title='Ny spiller'>
        <span className='sr-only'>Ny spiller</span>
        <span
          aria-hidden='true'
          className='block size-2 rounded-full bg-blue-500'
        />
      </span>
    )
  if (!change) return null
  const label = change > 0 ? `Opp ${change}` : `Ned ${-change}`
  return (
    <span title={label}>
      <span className='sr-only'>{label}</span>
      <span aria-hidden='true' className='inline-flex items-center gap-1'>
        <span className={change > 0 ? 'text-green-500' : 'text-red-500'}>
          {change > 0 ? '▲' : '▼'}
        </span>
        {Math.abs(change)}
      </span>
    </span>
  )
}

export default function PlayerStandings({
  users,
}: Readonly<{ users: UserInfo[] }>) {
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
  if (!users.length)
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {loc.no.common.noItems}
      </Empty>
    )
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
          <span className='flex flex-col items-center'>
            <span className='flex items-center gap-1'>
              <Award className='size-3.5' />
              {standing.totalRating.toFixed()}
            </span>
            <span className='flex items-center gap-2 text-xs text-foreground/70'>
              <RankChange change={standing.recentChange} />
              {record(user.id)}
            </span>
          </span>
        ),
      },
    ]
  })
  const rest = users.slice(podium.length)
  return (
    <div className='flex flex-col gap-4'>
      <Podium entries={podium} />
      {rest.length > 0 && (
        <div className='rounded-sm bg-background-secondary'>
          {rest.map(user => {
            const standing = byUser.get(user.id)
            return (
              <UserRow
                key={user.id}
                item={user}
                highlight
                rank={standing?.ranking}
                className='py-2.5'
                trailing={
                  <div className='flex items-center gap-3 text-sm font-semibold tabular-nums'>
                    {standing && <RankChange change={standing.recentChange} />}
                    <div className='min-w-10 text-right'>
                      <div>{standing?.totalRating.toFixed() ?? '—'}</div>
                      <div className='text-xs font-normal text-muted-foreground'>
                        {record(user.id)}
                      </div>
                    </div>
                  </div>
                }
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
