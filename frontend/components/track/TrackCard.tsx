import loc from '@common/locale/locales'
import {
  getTrackName,
  trackAuthorUrl,
  trackImageUrl,
  type Track,
} from '@common/models/track'
import { useState, type ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import TrackBadge from './TrackBadge'

type TrackCardProps = {
  track: Track
  className?: string
} & ComponentProps<'div'>

const environmentTints: Record<string, string> = {
  Canyon: 'from-fuchsia-500/25',
  Valley: 'from-lime-500/25',
  Lagoon: 'from-cyan-500/25',
  Stadium: 'from-orange-500/25',
}

export default function TrackCard({
  track,
  className,
  ...props
}: Readonly<TrackCardProps>) {
  const name = getTrackName(track)
  const imageUrl = trackImageUrl(track)
  const [failedImageUrl, setFailedImageUrl] = useState<string>()
  const showImage = imageUrl !== undefined && imageUrl !== failedImageUrl
  const tint = environmentTints[track.environment ?? ''] ?? 'from-white/10'

  return (
    <div
      className={twMerge(
        'relative isolate flex min-h-72 min-w-0 flex-col justify-end gap-2 overflow-hidden rounded-lg bg-black p-4',
        className
      )}
      {...props}>
      {showImage ? (
        <>
          <img
            src={imageUrl}
            alt=''
            onError={() => setFailedImageUrl(imageUrl)}
            className='absolute inset-0 -z-10 size-full object-cover'
          />
          <div className='absolute inset-0 -z-10 bg-linear-to-t from-black/90 to-transparent' />
        </>
      ) : (
        <div
          className={twMerge(
            'absolute inset-0 -z-10 bg-radial-[120%_140%_at_100%_50%] to-transparent',
            tint
          )}
        />
      )}

      <div className='flex min-w-0 flex-col'>
        <div
          className={twMerge(
            'flex min-w-0 items-baseline gap-2 font-kh-interface text-4xl leading-tight font-black tracking-tighter tabular-nums sm:text-6xl',
            name.length > 3 && 'text-3xl sm:text-4xl'
          )}>
          <span className='shrink-0 text-primary'>#</span>
          <span className='line-clamp-2 min-w-0 [overflow-wrap:anywhere]'>
            {name}
          </span>
        </div>
        {track.nickname && (
          <p className='font-kh-interface text-lg font-bold tracking-tight [overflow-wrap:anywhere] text-muted-foreground tabular-nums'>
            {'#' + track.name}
          </p>
        )}
      </div>

      <div className='flex min-w-0 items-center justify-between gap-4'>
        {track.author ? <TrackAuthor track={track} /> : <span />}
        <div className='flex min-w-0 flex-wrap justify-end gap-1.5'>
          {track.level && (
            <TrackBadge variant='outline' trackLevel={track.level} />
          )}
          {track.environment && (
            <TrackBadge variant='outline' environment={track.environment} />
          )}
        </div>
      </div>
    </div>
  )
}

function TrackAuthor({ track }: Readonly<{ track: Track }>) {
  const authorUrl = trackAuthorUrl(track)
  return (
    <p className='min-w-0 text-sm [overflow-wrap:anywhere] text-muted-foreground'>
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
