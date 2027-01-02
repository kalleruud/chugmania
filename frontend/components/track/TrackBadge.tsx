import { Badge } from '@/components/ui/badge'
import { twMerge } from 'tailwind-merge'
import type { TrackLevel } from '../../../backend/database/schema'

export type TrackBadgeProps = Parameters<typeof Badge>['0'] &
  (
    | {
        trackLevel: TrackLevel
        environment?: never
      }
    | {
        trackLevel?: never
        environment: string
      }
  )

export default function TrackBadge({
  trackLevel,
  environment,
  className,
  ...rest
}: Readonly<TrackBadgeProps>) {
  return (
    <Badge
      data-track={trackLevel ?? environment}
      variant='secondary'
      className={twMerge('max-w-full', className)}
      title={trackLevel ?? environment}
      {...rest}>
      <span className='truncate lowercase'>{trackLevel ?? environment}</span>
    </Badge>
  )
}
