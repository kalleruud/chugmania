import { useData } from '@/contexts/DataContext'
import type { Match } from '@common/models/match'

export function useBroadcastable(match: Match) {
  const { matches } = useData()
  return !!matches?.some(item => item.id === match.id)
}
