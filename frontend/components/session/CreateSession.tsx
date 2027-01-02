import CreateDialog from '@/components/CreateDialog'
import { useAuth } from '@/contexts/AuthContext'
import loc from '@common/locale/locales'
import { Plus } from 'lucide-react'
import { Button } from '../ui/button'
import SessionForm from './SessionForm'

export default function CreateSession({ home }: Readonly<{ home?: boolean }>) {
  const { isLoggedIn, loggedInUser } = useAuth()
  if (!isLoggedIn || loggedInUser.role === 'user') return null
  return (
    <CreateDialog Form={SessionForm} copy={loc.no.session.create}>
      <Button
        variant={home ? 'outline' : 'default'}
        className={
          home
            ? 'h-13 justify-start border-dashed bg-transparent text-base'
            : undefined
        }>
        <Plus data-icon='inline-start' />
        Opprett
      </Button>
    </CreateDialog>
  )
}
