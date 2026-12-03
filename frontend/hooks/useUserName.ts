import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { getUserFullName } from '@common/models/user'

export function useUserName(): (id: string | null) => string {
  const { users } = useData()
  return id => {
    const user = users?.find(u => u.id === id)
    return user ? getUserFullName(user) : loc.no.match.unknownUser
  }
}
