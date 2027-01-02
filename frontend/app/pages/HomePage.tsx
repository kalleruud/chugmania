import ActiveEntryPanel from '@/components/now/ActiveEntryPanel'
import UserCard from '@/components/user/UserCard'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { isOngoing } from '@common/utils/date'
import ChugsContent from './ChugsContent'
import SessionsContent from './SessionsContent'
import TracksContent from './TracksContent'
import UsersContent from './UsersContent'

export default function Home() {
  const { loggedInUser } = useAuth()
  const { sessions } = useData()

  return (
    <>
      {sessions?.filter(isOngoing).map(session => (
        <ActiveEntryPanel
          key={session.id}
          session={session}
          className='section'
        />
      ))}
      {loggedInUser && <UserCard user={loggedInUser} home />}
      <SessionsContent home />
      <div className='grid desktop:grid-cols-[4fr_3fr] desktop:divide-x'>
        <TracksContent home />
        <div className='min-w-0'>
          <UsersContent home />
          <ChugsContent home />
        </div>
      </div>
    </>
  )
}
