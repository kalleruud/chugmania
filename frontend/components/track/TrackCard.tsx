import { useTrackImage } from '@/hooks/useTrackImage'
import loc from '@common/locale/locales'
import { getTrackName, trackAuthorUrl, type Track } from '@common/models/track'
import { type ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import EnvironmentLogo from './EnvironmentLogo'
import TrackBadge from './TrackBadge'
import TrackMinimapIcon from './TrackMinimapIcon'

type TrackCardProps = {
  track: Track
  compact?: boolean
  className?: string
} & ComponentProps<'div'>

const environmentTints: Record<string, string> = {
  Canyon: 'from-fuchsia-500/25',
  Valley: 'from-lime-500/25',
  Lagoon: 'from-cyan-500/25',
  Stadium: 'from-orange-500/25',
}

function nameClassName(compact: boolean, name: string) {
  if (compact) return 'text-3xl'
  return name.length > 3 ? 'text-3xl sm:text-4xl' : 'text-4xl sm:text-6xl'
}

export default function TrackCard({
  track,
  compact = false,
  className,
  ...props
}: Readonly<TrackCardProps>) {
  const name = getTrackName(track)
  const { imageUrl, onError } = useTrackImage(track)
  const tint = environmentTints[track.environment ?? ''] ?? 'from-white/10'

  return (
    <div
      className={twMerge(
        'relative isolate flex min-h-72 min-w-0 items-end gap-4 overflow-hidden rounded-lg bg-black p-4',
        compact && 'min-h-28 p-3',
        className
      )}
      {...props}>
      {imageUrl ? (
        <>
          <img
            src={imageUrl}
            alt=''
            onError={onError}
            className={twMerge(
              'absolute inset-0 -z-10 size-full object-cover',
              compact &&
                'object-[center_65%] transition-transform duration-500 ease-out group-hover/card:scale-102'
            )}
          />
          <div
            className={twMerge(
              'absolute inset-0 -z-10 bg-linear-to-t from-black/90 to-transparent',
              compact && 'via-black/25 via-70%'
            )}
          />
        </>
      ) : (
        <div
          className={twMerge(
            'absolute inset-0 -z-10 bg-radial-[120%_140%_at_100%_50%] to-transparent',
            tint
          )}
        />
      )}

      <div className='flex min-w-0 flex-1 flex-col'>
        <div
          className={twMerge(
            'flex min-w-0 items-baseline gap-2 font-kh-interface leading-tight font-black tracking-tighter uppercase tabular-nums',
            nameClassName(compact, name)
          )}>
          <span className='shrink-0 text-primary'>#</span>
          <div className='min-w-0 flex-1'>
            <p className='line-clamp-2 [overflow-wrap:anywhere]'>{name}</p>
          </div>
        </div>
        {track.nickname && (
          <p
            className={twMerge(
              'font-kh-interface text-lg font-bold tracking-tight [overflow-wrap:anywhere] text-muted-foreground uppercase tabular-nums',
              compact && 'text-sm'
            )}>
            {'#\u2009' + track.name}
          </p>
        )}
        {!compact && track.author && <TrackAuthor track={track} />}
      </div>

      <div className='flex shrink-0 items-center gap-2'>
        {track.metadata ? (
          <TrackMinimapIcon
            track={track}
            className={compact ? 'size-10' : 'size-16'}
          />
        ) : (
          track.level && (
            <TrackBadge variant='outline' trackLevel={track.level} />
          )
        )}
        <EnvironmentLogo
          track={track}
          className={compact ? 'size-13' : 'size-22'}
        />
      </div>
    </div>
  )
}

function TrackAuthor({ track }: Readonly<{ track: Track }>) {
  const authorUrl = trackAuthorUrl(track)
  return (
    <p className='mt-2 min-w-0 text-sm [overflow-wrap:anywhere] text-muted-foreground'>
      {loc.no.tracks.by}{' '}
      {authorUrl ? (
        <a
          href={authorUrl}
          target='_blank'
          rel='noopener noreferrer'
          className='rounded-sm font-medium text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-primary'>
          {track.author}
        </a>
      ) : (
        <span className='font-medium text-foreground'>{track.author}</span>
      )}
    </p>
  )
}
