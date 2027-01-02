import CreateDialog from '@/components/CreateDialog'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import PlayerStandings from '@/components/user/PlayerStandings'
import UserForm from '@/components/user/UserForm'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { PlusIcon } from '@heroicons/react/24/solid'

export default function UsersContent({ home }: Readonly<{ home?: boolean }>) {
  const { users: ud, rankings } = useData()
  const { isLoggedIn, loggedInUser } = useAuth()
  const isModerator = isLoggedIn && loggedInUser.role !== 'user'

  if (!ud) return <Skeleton className='m-4 h-40' />
  const users = ud
    .filter(u => !u.email.endsWith('@chugmania.no') || !home)
    .toSorted((a, b) => {
      const rankA =
        rankings.find(r => r.user === a.id)?.ranking ?? Number.MAX_SAFE_INTEGER
      const rankB =
        rankings.find(r => r.user === b.id)?.ranking ?? Number.MAX_SAFE_INTEGER
      return rankA - rankB
    })
    .slice(0, home ? 3 : undefined)

  return (
    <div className={home ? 'section' : undefined}>
      <PageHeader
        title={loc.no.users.title}
        description={
          home ? 'Plassendring siste tre økter.' : loc.no.users.description
        }
        to={home ? '/users' : undefined}>
        {isModerator && !home && (
          <CreateDialog Form={UserForm} copy={loc.no.user.create}>
            <Button>
              <PlusIcon data-icon='inline-start' />
              Opprett
            </Button>
          </CreateDialog>
        )}
      </PageHeader>
      <div className={home ? '' : 'section'}>
        {!home && (
          <div className='toolbar mb-6'>
            <h2>Rangering</h2>
            <span className='font-kh-interface text-sm text-muted-foreground uppercase'>
              {users.length} spillere
            </span>
          </div>
        )}
        <PlayerStandings users={users} compact={home} />
      </div>
    </div>
  )
}
