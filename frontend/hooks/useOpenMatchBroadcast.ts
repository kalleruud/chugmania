import { useData } from '@/contexts/DataContext'
import type { Match } from '@common/models/match'
import { useLocation, useNavigate } from 'react-router'

export function useOpenMatchBroadcast() {
  const { matches } = useData()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()

  return (match: Match) => {
    if (!matches?.some(({ id }) => id === match.id)) return
    void navigate(`/broadcast/${encodeURIComponent(match.id)}`, {
      state: { from: pathname + search },
    })
  }
}
