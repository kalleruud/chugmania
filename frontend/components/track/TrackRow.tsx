import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item'
import { useTrackImage } from '@/hooks/useTrackImage'
import { getTrackName, type Track } from '@common/models/track'
import { ChevronRight } from 'lucide-react'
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
        <ItemMedia className='size-12 overflow-hidden rounded-md bg-muted'>
          {imageUrl && (
            <img
              src={imageUrl}
              alt=''
              loading='lazy'
              onError={onError}
              className='size-full object-cover'
            />
          )}
        </ItemMedia>
      )}
      <ItemContent className='min-w-0 flex-row items-center justify-between gap-3'>
        <ItemTitle className='w-auto min-w-0 flex-1 flex-col items-start gap-0 font-kh-interface text-2xl tracking-tight tabular-nums'>
          <div className='flex w-full min-w-0 items-center gap-2'>
            <span
              className={twMerge(
                'shrink-0 text-primary',
                !track && 'text-muted-foreground'
              )}>
              #
            </span>
            {track ? (
              <p className='min-w-0 truncate'>{getTrackName(track)}</p>
            ) : (
              <span className='text-muted-foreground/50'>000</span>
            )}
          </div>
          {track?.nickname && (
            <p className='w-full truncate text-sm font-bold text-muted-foreground uppercase'>
              {'# ' + track.name}
            </p>
          )}
        </ItemTitle>
        {track && (
          <div className='flex max-w-1/2 min-w-0 shrink-0 flex-wrap items-center justify-end gap-1.5'>
            {track.metadata ? (
              <TrackMinimapIcon track={track} />
            ) : (
              track.level && (
                <TrackBadge variant='outline' trackLevel={track.level} />
              )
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
    'gap-3 text-left',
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
