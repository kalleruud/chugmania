import { useData } from '@/contexts/DataContext'
import { twMerge } from 'tailwind-merge'

export default function RatingChange({
  user,
  session,
}: Readonly<{ user: string; session: string }>) {
  const { rankings } = useData()
  const delta = rankings?.find(row => row.user === user)?.sessionChanges[
    session
  ]
  if (delta === undefined) return null
  return (
    <span className='block text-sm font-normal text-muted-foreground normal-case'>
      <span
        className={twMerge(
          'metric text-base',
          delta > 0 && 'text-up',
          delta < 0 && 'text-destructive'
        )}>
        {delta > 0 && '+'}
        {delta}
      </span>{' '}
      rating
    </span>
  )
}
