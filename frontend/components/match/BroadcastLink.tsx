import { useData } from '@/contexts/DataContext'
import type { Match } from '@common/models/match'
import { Tv } from 'lucide-react'
import { Link } from 'react-router'

export default function BroadcastLink({ match }: { match: Match }) {
  const { matches } = useData()
  if (!matches?.some(item => item.id === match.id)) return null
  return (
    <Link
      to={`/broadcast/${encodeURIComponent(match.id)}`}
      onClick={e => e.stopPropagation()}
      aria-label='Åpne kampsending'
      title='Åpne kampsending'
      className='flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/10 hover:text-foreground'>
      <Tv className='size-4' />
    </Link>
  )
}
