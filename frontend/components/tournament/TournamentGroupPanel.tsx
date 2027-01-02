import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { TournamentDetails } from '@common/models/tournament'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import UserRow from '../user/UserRow'

export default function TournamentGroupPanel({
  group,
  advancementCount,
  href,
}: Readonly<{
  group: TournamentDetails['groups'][number]
  advancementCount: number
  href?: string
}>) {
  const { users } = useData()
  const hasResults = group.progress.decided > 0

  const players = group.standings.map(s => ({
    ...s,
    user: users?.find(u => u.id === s.user),
  }))

  return (
    <Card className='gap-0 overflow-hidden py-0'>
      <CardHeader className='relative flex items-center justify-between gap-2 border-b px-4 py-3 [.border-b]:pb-3'>
        {href && (
          <Link
            to={href}
            aria-label={`${loc.no.tournament.group} ${group.code}: ${group.name}`}
            className='absolute inset-0 rounded-sm transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-primary'
          />
        )}
        <div className='pointer-events-none relative min-w-0 flex-1'>
          <p className='truncate font-f1 text-sm font-bold text-muted-foreground uppercase'>
            {loc.no.tournament.group} {group.code}
          </p>
          <h3 className='truncate'>{group.name}</h3>
        </div>
        {href && (
          <ChevronRight
            aria-hidden
            className='pointer-events-none relative size-4 shrink-0'
          />
        )}
      </CardHeader>

      <CardContent className='px-0'>
        {players.map((p, index) =>
          p.user === undefined ? null : (
            <UserRow
              key={p.user.id}
              className='min-h-12 gap-2 rounded-none border-0 border-b border-border px-4 py-1 last:border-b-0'
              item={p.user}
              rank={hasResults ? p.rank : index + 1}
              highlight={hasResults && p.rank <= advancementCount}>
              <p className='metric flex'>
                {p.wins}–{p.losses}
              </p>
            </UserRow>
          )
        )}
      </CardContent>
    </Card>
  )
}
