import UserAchievements from '@/components/achievement/UserAchievements'
import TrackLeaderboard from '@/components/track/TrackLeaderboard'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Spinner } from '@/components/ui/spinner'
import UserCard from '@/components/user/UserCard'
import { useData } from '@/contexts/DataContext'
import { useDetailRecord } from '@/hooks/useDetailRecord'
import loc from '@common/locale/locales'
import { getUserFullName } from '@common/models/user'

export default function UserPage() {
  const { users, tracks, isLoadingData } = useData()
  const user = useDetailRecord(users, 'users', loc.no.user.deleted)

  if (isLoadingData || !user) {
    return (
      <div className='flex h-dvh w-full items-center-safe justify-center-safe'>
        <Spinner className='size-6' />
      </div>
    )
  }

  const fullName = getUserFullName(user)

  return (
    <div className='flex flex-col gap-12'>
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink to='/'>{loc.no.common.home}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink to='/users'>{loc.no.users.title}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{fullName}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <UserCard user={user} />

      <UserAchievements user={user.id} className='-mt-6' />

      {tracks.map(track => (
        <TrackLeaderboard
          key={track.id}
          track={track}
          user={user.id}
          filter='all'
        />
      ))}
    </div>
  )
}
