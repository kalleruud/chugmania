import { drawIcon, ICON_STYLE } from '@/lib/minimap'
import type { Track } from '@common/models/track'
import { useId, useMemo } from 'react'
import { twMerge } from 'tailwind-merge'
import type { TrackLevel } from '../../../backend/database/schema'
import MinimapLine from './MinimapLine'

const levelColors: Record<TrackLevel, string> = {
  white: 'text-route-line',
  green: 'text-route-green',
  blue: 'text-route-blue',
  red: 'text-red-400',
  black: 'text-neutral-400',
  custom: 'text-maybe',
}

const { size, stroke, gap } = ICON_STYLE

type TrackMinimapIconProps = {
  track: Pick<Track, 'metadata' | 'level'>
  className?: string
}

export default function TrackMinimapIcon({
  track,
  className,
}: Readonly<TrackMinimapIconProps>) {
  const mask = `minimap-gap-${useId().replaceAll(/[^\w-]/g, '')}`
  const route = track.metadata?.route
  const icon = useMemo(() => route && drawIcon(route), [route])
  if (!icon) return undefined

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${size} ${size}`}
      className={twMerge(
        'size-10 shrink-0',
        track.level ? levelColors[track.level] : 'text-foreground',
        className
      )}>
      <mask id={mask} maskUnits='userSpaceOnUse'>
        <rect width={size} height={size} fill='#ffffff' />
        {icon.gaps.map((points, i) => (
          <MinimapLine
            key={i}
            points={points}
            stroke='#000000'
            width={stroke + gap * 2}
            cap='butt'
          />
        ))}
      </mask>
      <g mask={`url(#${mask})`}>
        {icon.pieces.map((points, i) => (
          <MinimapLine
            key={i}
            points={points}
            stroke='currentColor'
            width={stroke}
          />
        ))}
      </g>
      {icon.decks.map((points, i) => (
        <MinimapLine
          key={i}
          points={points}
          stroke='currentColor'
          width={stroke}
        />
      ))}
    </svg>
  )
}
