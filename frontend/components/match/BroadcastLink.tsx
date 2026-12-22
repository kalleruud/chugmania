import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { Tv } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { Button } from '../ui/button'

export default function BroadcastLink({ match }: { match: Match }) {
  const { matches } = useData()
  const { pathname, search } = useLocation()
  if (!matches?.some(item => item.id === match.id)) return null
  return (
    <Button
      asChild
      variant='ghost'
      size='icon-sm'
      title={loc.no.match.broadcast}
      aria-label={loc.no.match.broadcast}>
      <Link
        to={`/broadcast/${encodeURIComponent(match.id)}`}
        state={{ from: pathname + search }}
        onClick={e => e.stopPropagation()}>
        <Tv />
      </Link>
    </Button>
  )
}
