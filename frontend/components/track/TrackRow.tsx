import { Item } from '@/components/ui/item'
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
  compact,
  children,
}: Readonly<BaseRowProps<Track | null | undefined> & { compact?: boolean }>) {
  const { imageUrl, onError } = useTrackImage(track)

  const full = !hideLink && !compact
  const content = (
    <>
      {track && (
        <div
          className={twMerge(
            'relative grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-xs bg-track-placeholder',
            hideLink && '@max-[240px]/track:hidden',
            full &&
              'desktop:h-24 desktop:w-44 @max-[300px]/track:h-11 @max-[300px]/track:w-16',
            compact && 'h-9 w-14'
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
              imageUrl && 'absolute right-1 bottom-1 size-7 desktop:size-10',
              compact && 'size-6 desktop:size-6'
            )}
          />
        </div>
      )}
      <div className='min-w-0 flex-1'>
        <div
          className={twMerge(
            'metric truncate',
            hideLink &&
              '@max-[240px]/track:wrap-anywhere @max-[240px]/track:whitespace-normal',
            full && 'desktop:text-2xl'
          )}
          title={track ? getTrackName(track) : undefined}>
          <span className='text-primary'># </span>
          {track ? getTrackName(track) : '–'}
        </div>
        {children}
        {!compact && track?.nickname && (
          <div className='truncate font-kh-interface text-sm text-muted-foreground'>
            # {track.name}
          </div>
        )}
      </div>
      {track && !compact && (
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
    'flex min-w-0 flex-nowrap items-center gap-3 rounded-none border-0 p-2 text-left text-base',
    hideLink ? '@container/track' : 'hover:bg-muted',
    full && 'desktop:gap-4 desktop:p-3',
    compact && 'h-14 gap-2 text-sm',
    highlight && 'bg-joined-surface',
    className
  )
  if (hideLink || !track) return <Item className={style}>{content}</Item>
  return (
    <Item asChild className={style}>
      <Link onClick={e => e.stopPropagation()} to={'/tracks/' + track.id}>
        {content}
        {!compact && (
          <ArrowRight className='hidden size-4 shrink-0 text-muted-foreground desktop:block' />
        )}
      </Link>
    </Item>
  )
}
