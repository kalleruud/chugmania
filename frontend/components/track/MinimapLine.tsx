import type { Point } from '@/lib/minimap'

type MinimapLineProps = {
  points: Point[]
  stroke: string
  width: number
  cap?: 'round' | 'butt'
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

export default function MinimapLine({
  points,
  stroke,
  width,
  cap = 'round',
}: Readonly<MinimapLineProps>) {
  return (
    <polyline
      points={points.map(p => `${round(p.x)},${round(p.y)}`).join(' ')}
      fill='none'
      stroke={stroke}
      strokeWidth={width}
      strokeLinecap={cap}
      strokeLinejoin='round'
    />
  )
}
