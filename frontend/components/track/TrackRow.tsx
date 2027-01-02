import { useTrackImage } from '@/hooks/useTrackImage'
import { getTrackName, type Track } from '@common/models/track'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import type { BaseRowProps } from '../row/RowProps'
import EnvironmentLogo from './EnvironmentLogo'
import TrackBadge from './TrackBadge'
import TrackMinimapIcon from './TrackMinimapIcon'

export function TrackRow({
  item: track,
  className,
  hideLink,
  highlight,
}: Readonly<BaseRowProps<Track | null | undefined>>) {
  const { imageUrl, onError } = useTrackImage(track)

  const content = (
    <>
      {track && (
        <div
          className={twMerge(
            'relative grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-xs bg-[#302c00]',
            hideLink && '@max-[240px]/track:hidden',
            !hideLink && 'desktop:h-24 desktop:w-44'
          )}>
          {imageUrl && (
            <img
              src={imageUrl}
              alt=''
              onError={onError}
              loading='lazy'
              className='absolute size-full object-cover'
            />
          )}
          <EnvironmentLogo
            track={track}
            className={twMerge(
              'size-10',
              imageUrl && 'absolute right-1 bottom-1 size-7 desktop:size-10'
            )}
          />
        </div>
      )}
      <div className='min-w-0 flex-1'>
        <div
          className={twMerge(
            'metric truncate',
            hideLink
              ? '@max-[240px]/track:wrap-anywhere @max-[240px]/track:whitespace-normal'
              : 'desktop:text-2xl'
          )}
          title={track ? getTrackName(track) : undefined}>
          <span className='text-primary'># </span>
          {track ? getTrackName(track) : '–'}
        </div>
        {track?.nickname && (
          <div className='truncate font-kh-interface text-sm text-muted-foreground'>
            # {track.name}
          </div>
        )}
      </div>
      {track && (
        <span className={hideLink ? '@max-[240px]/track:hidden' : undefined}>
          {!track.metadata?.route && track.level ? (
            <TrackBadge trackLevel={track.level} />
          ) : (
            <TrackMinimapIcon track={track} className='size-11' />
          )}
        </span>
      )}
    </>
  )
  const style = twMerge(
    'flex min-w-0 items-center gap-3 p-2 text-left',
    hideLink ? '@container/track' : 'hover:bg-muted desktop:gap-4 desktop:p-3',
    highlight && 'bg-joined-surface',
    className
  )
  if (hideLink || !track) return <div className={style}>{content}</div>
  return (
    <Link
      onClick={e => e.stopPropagation()}
      to={'/tracks/' + track.id}
      className={style}>
      {content}
      <ArrowRight className='hidden size-4 shrink-0 text-muted-foreground desktop:block' />
    </Link>
  )
}
