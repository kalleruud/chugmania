import { useTrackImage } from '@/hooks/useTrackImage'
import loc from '@common/locale/locales'
import { getTrackName, trackAuthorUrl, type Track } from '@common/models/track'
import { Trash2 } from 'lucide-react'
import { type ComponentProps } from 'react'
import EnvironmentLogo from './EnvironmentLogo'
import TrackBadge from './TrackBadge'

export default function TrackCard({
  track,
  children,
}: Readonly<{ track: Track } & ComponentProps<'div'>>) {
  const { imageUrl, onError } = useTrackImage(track)
  return (
    <div className='section flex flex-col gap-6 pt-0 desktop:flex-row desktop:items-center'>
      <div className='relative grid aspect-[11/6] place-items-center overflow-hidden rounded-sm bg-[#302c00] desktop:w-[38%]'>
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=''
            onError={onError}
            className='absolute size-full object-cover'
          />
        ) : (
          <EnvironmentLogo track={track} className='size-24' />
        )}
        {track.deletedAt && (
          <Trash2
            aria-label={loc.no.tracks.deleted}
            className='relative size-16'
          />
        )}
      </div>
      <div className='relative min-w-0 flex-1'>
        {imageUrl && (
          <EnvironmentLogo
            track={track}
            className='absolute top-0 right-0 size-14 desktop:hidden'
          />
        )}
        <h1 className='metric pr-15 text-2xl wrap-anywhere desktop:pr-0 desktop:text-[44px]'>
          <span className='text-primary'># </span>
          {getTrackName(track)}
        </h1>
        <div className='mb-4 flex items-baseline gap-1 text-sm text-muted-foreground'>
          {!track.metadata?.route && track.level && (
            <TrackBadge trackLevel={track.level} />
          )}
          {track.nickname && <>#{track.name} · </>}
          {track.author && <TrackAuthor track={track} />}
        </div>
        <div className='flex flex-wrap gap-2'>{children}</div>
      </div>
      {imageUrl && (
        <EnvironmentLogo
          track={track}
          className='hidden size-24 desktop:inline-flex'
        />
      )}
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
