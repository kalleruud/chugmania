import {
  drawMap,
  MAP_STYLE,
  sectorColor,
  type GoalLine,
  type MapDrawing,
  type MapLayer,
  type Point,
} from '@/lib/minimap'
import loc from '@common/locale/locales'
import { getTrackName, type Track } from '@common/models/track'
import { useMemo, type ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import MinimapLine from './MinimapLine'

const { edgeWidth, roadWidth, centreWidth, edgeColor, roadColor } = MAP_STYLE

function CentreLines({ paths }: Readonly<{ paths: Point[][] }>) {
  return paths.map((path, i) => (
    <MinimapLine
      key={i}
      points={path}
      stroke={sectorColor(path[0].sector)}
      width={centreWidth}
    />
  ))
}

function Goal({ x, y, angle, checkered }: Readonly<GoalLine>) {
  const depth = 14
  const rows = 4
  const cell = edgeWidth / rows
  const cells = Array.from({ length: rows * 2 }, (_, i) => i).filter(
    i => checkered && (Math.floor(i / 2) + (i % 2)) % 2 === 0
  )
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect
        x={-depth / 2}
        y={-edgeWidth / 2}
        width={depth}
        height={edgeWidth}
        fill='#ffffff'
      />
      {cells.map(i => (
        <rect
          key={i}
          x={-depth / 2 + (i % 2) * (depth / 2)}
          y={-edgeWidth / 2 + Math.floor(i / 2) * cell}
          width={depth / 2}
          height={cell}
          fill={roadColor}
        />
      ))}
    </g>
  )
}

function Chevrons({ x, y, angle }: Readonly<MapDrawing['arrow']>) {
  const chevron = (offset: number) =>
    `M ${offset - 7} -10 L ${offset + 3} 0 L ${offset - 7} 10`
  return (
    <g
      transform={`translate(${x} ${y}) rotate(${angle})`}
      fill='none'
      strokeLinecap='round'
      strokeLinejoin='round'>
      {[-6, 8].map(offset => (
        <g key={offset}>
          <path d={chevron(offset)} stroke={roadColor} strokeWidth={9} />
          <path d={chevron(offset)} stroke='#ffffff' strokeWidth={4.5} />
        </g>
      ))}
    </g>
  )
}

function Layer({ layer }: Readonly<{ layer: MapLayer }>) {
  if (layer.kind === 'goal') return <Goal {...layer.line} />
  return (
    <g>
      <MinimapLine
        points={layer.deck}
        stroke={edgeColor}
        width={edgeWidth}
        cap='butt'
      />
      <MinimapLine points={layer.deck} stroke={roadColor} width={roadWidth} />
      <CentreLines paths={layer.centre} />
    </g>
  )
}

type TrackMinimapProps = {
  track: Track
} & ComponentProps<'svg'>

export default function TrackMinimap({
  track,
  className,
  ...props
}: Readonly<TrackMinimapProps>) {
  const route = track.metadata?.route
  const map = useMemo(() => route && drawMap(route), [route])
  if (!map) return undefined

  return (
    <svg
      role='img'
      aria-label={loc.no.tracks.minimap.alt(getTrackName(track))}
      viewBox={`0 0 ${Math.round(map.width)} ${Math.round(map.height)}`}
      className={twMerge('mx-auto max-h-[28rem] w-full', className)}
      {...props}>
      <MinimapLine points={map.road} stroke={edgeColor} width={edgeWidth} />
      <MinimapLine points={map.road} stroke={roadColor} width={roadWidth} />
      <CentreLines paths={map.centre} />
      {map.layers.map((layer, i) => (
        <Layer key={i} layer={layer} />
      ))}
      <Chevrons {...map.arrow} />
    </svg>
  )
}
