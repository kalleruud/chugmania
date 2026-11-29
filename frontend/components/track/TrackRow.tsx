import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item'
import { useTrackImage } from '@/hooks/useTrackImage'
import { getTrackName, type Track } from '@common/models/track'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import type { BaseRowProps } from '../row/RowProps'
import EnvironmentLogo from './EnvironmentLogo'
import TrackBadge from './TrackBadge'

export function TrackRow({
  item: track,
  className,
  hideLink,
  highlight,
}: Readonly<BaseRowProps<Track | null | undefined>>) {
  const { imageUrl, onError } = useTrackImage(track)

  const content = (
    <>
      {imageUrl && (
        <img
          src={imageUrl}
          alt=''
          loading='lazy'
          onError={onError}
          className='pointer-events-none absolute inset-0 -z-10 size-full [mask-image:linear-gradient(to_right,transparent,black)] object-cover object-[center_65%] opacity-15 transition-opacity duration-300 group-hover/item:opacity-25 group-focus-visible/item:opacity-25'
        />
      )}
      <ItemContent className='min-w-0 flex-row items-center justify-between gap-2'>
        <ItemTitle className='min-w-0 flex-1 items-start font-kh-interface text-2xl tracking-tight tabular-nums'>
          <span
            className={twMerge(
              'shrink-0 text-primary',
              !track && 'text-muted-foreground'
            )}>
            #
          </span>
          {track ? (
            <span className='min-w-0 [overflow-wrap:anywhere]'>
              {getTrackName(track)}
            </span>
          ) : (
            <span className='text-muted-foreground/50'>000</span>
          )}
        </ItemTitle>
        {track && (
          <div className='flex max-w-1/2 min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5'>
            {track.level && (
              <TrackBadge variant='outline' trackLevel={track.level} />
            )}
            <EnvironmentLogo track={track} />
          </div>
        )}
      </ItemContent>
      {!hideLink && track && (
        <ItemActions>
          <ChevronRight className='size-4' />
        </ItemActions>
      )}
    </>
  )

  const rowClassName = twMerge(
    'relative isolate overflow-hidden',
    highlight && 'bg-foreground/3',
    className
  )

  if (hideLink || !track) {
    return (
      <Item key={track?.id} className={rowClassName} asChild>
        <div>{content}</div>
      </Item>
    )
  }

  return (
    <Item key={track.id} className={rowClassName} asChild>
      <Link to={`/tracks/${track.id}`}>{content}</Link>
    </Item>
  )
}
