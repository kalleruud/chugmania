import { PageBreadcrumb } from '@/components/PageHeader'
import UserAchievements from '@/components/achievement/UserAchievements'
import { ViewMenu } from '@/components/timeentries/ViewMenu'
import TrackLeaderboard from '@/components/track/TrackLeaderboard'
import { PageSpinner } from '@/components/ui/spinner'
import UserCard from '@/components/user/UserCard'
import { useData } from '@/contexts/DataContext'
import { useDetailRecord } from '@/hooks/useDetailRecord'
import { useView } from '@/hooks/useView'
import loc from '@common/locale/locales'
import { getUserFullName } from '@common/models/user'
import { hasWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset } from '@common/utils/tournament'

export default function UserPage() {
  const [view, setView] = useView('all')
  const { users, tracks, timeEntries, matches, isLoadingData } = useData()
  const user = useDetailRecord(users, 'users', loc.no.user.deleted)

  if (isLoadingData || !user) {
    return <PageSpinner />
  }

  const fullName = getUserFullName(user)

  return (
    <div>
      <PageBreadcrumb
        title={fullName}
        parents={[{ to: '/users', title: loc.no.users.title }]}
      />

      <UserCard className='pt-0' user={user} />

      <UserAchievements user={user.id} />

      <section className='section'>
        <div className='toolbar mb-4'>
          <h2>Beste tider</h2>
          <ViewMenu view={view} onChange={setView} />
        </div>
        <TrackLeaderboard
          tracks={tracks}
          view={view}
          entries={timeEntries.filter(e => e.user === user.id)}
          matches={matches.filter(
            m =>
              m.winner === user.id &&
              hasWinnerDuration(m) &&
              !isInactiveFinalReset(m)
          )}
        />
      </section>
    </div>
  )
}
