import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useData } from '@/contexts/DataContext'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import type { TournamentDetails } from '@common/models/tournament'
import { ChevronRight } from 'lucide-react'
import { Fragment } from 'react'
import { Link } from 'react-router'

export default function TournamentGroupTable({
  group,
  advancementCount,
  showRanks = true,
  className,
}: Readonly<{
  group: TournamentDetails['groups'][number]
  advancementCount: number
  showRanks?: boolean
  className?: string
}>) {
  const { users } = useData()

  return (
    <div className={cn('px-1', className)}>
      <table className='w-full table-auto border-separate border-spacing-x-4 border-spacing-y-3'>
        <caption className='sr-only'>
          {loc.no.tournament.groupStandings}
        </caption>

        <thead className='border-b text-sm text-muted-foreground'>
          <tr>
            <th scope='col' className='text-left font-medium'>
              {loc.no.tournament.rank}
            </th>
            <th scope='col' className='w-full text-left font-medium'>
              {loc.no.user.role.user}
            </th>
            <th scope='col' className='text-right font-medium'>
              {loc.no.tournament.wins}
            </th>
            <th scope='col' className='text-right font-medium'>
              {loc.no.tournament.losses}
            </th>
            <th scope='col' className='text-right font-medium'>
              {loc.no.tournament.matchesPlayed}
            </th>
            <th scope='col' className='font-medium'>
              {loc.no.tournament.winPercentage}
            </th>
          </tr>
        </thead>

        <tbody>
          {group.standings.map(standing => {
            const user = users?.find(user => user.id === standing.user)
            if (!user) return null

            return (
              <Fragment key={standing.user}>
                <tr className='tabular-nums'>
                  <td
                    className={cn(
                      'text-center font-kh-interface font-bold',
                      showRanks &&
                        standing.rank <= advancementCount &&
                        'text-primary'
                    )}>
                    {showRanks ? standing.rank : '–'}
                  </td>
                  <th
                    scope='row'
                    className='-ml-2 block min-w-0 flex-1 truncate text-start font-f1 uppercase'>
                    <Button variant='ghost' size='sm' asChild>
                      <Link to={'/users/' + user.id}>
                        <span className='font-bold sm:hidden'>
                          {user.shortName || user.firstName}
                        </span>
                        <span className='mr-1 hidden font-medium sm:inline'>
                          {user.firstName}
                        </span>
                        <span className='hidden font-bold sm:inline'>
                          {user.lastName}
                        </span>
                        <ChevronRight className='size-4 text-muted-foreground' />
                      </Link>
                    </Button>
                  </th>
                  <td className='text-right font-kh-interface'>
                    {standing.wins}
                  </td>
                  <td className='text-right font-kh-interface'>
                    {standing.losses}
                  </td>
                  <td className='text-right font-kh-interface'>
                    {standing.matchesPlayed}
                  </td>
                  <td>
                    <Progress className='w-24' value={standing.winPercentage} />
                  </td>
                </tr>
                {standing.explanation && (
                  <tr>
                    <td colSpan={2} className='text-xs text-muted-foreground'>
                      {
                        loc.no.tournament.standingExplanation[
                          standing.explanation
                        ]
                      }
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
