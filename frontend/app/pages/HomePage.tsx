import ActiveEntryPanel from '@/components/now/ActiveEntryPanel'
import { PageHeader } from '@/components/PageHeader'
import UserCard from '@/components/user/UserCard'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { isOngoing } from '@common/utils/date'
import { ShieldExclamationIcon } from '@heroicons/react/24/solid'
import { ChugsContent } from './ChugsContent'
import { SessionsContent } from './SessionsContent'
import { TracksContent } from './TracksContent'
import { UsersContent } from './UsersContent'

export default function Home() {
  const { loggedInUser } = useAuth()
  const { sessions } = useData()

  return (
    <div className='flex flex-col gap-8'>
      <h1 className='text-primary'>Chugmania</h1>
      {loggedInUser && <UserCard user={loggedInUser} />}

      {loggedInUser?.role === 'admin' && (
        <PageHeader
          className='mx-2 my-0'
          title={loc.no.admin.title}
          Icon={ShieldExclamationIcon}
          to='/admin'
        />
      )}

      {sessions?.filter(isOngoing).map(session => (
        <ActiveEntryPanel
          className='rounded-sm border bg-background p-2'
          key={session.id}
          session={session}
        />
      ))}

      <SessionsContent
        className='rounded-sm border bg-background p-2'
        showLink
      />
      <TracksContent
        className='rounded-sm border bg-background p-2'
        limit={5}
        showLink
      />
      <UsersContent
        className='rounded-sm border bg-background p-2'
        limit={5}
        showLink
      />
      <ChugsContent
        className='rounded-sm border bg-background p-2'
        limit={5}
        showLink
      />
    </div>
  )
}
