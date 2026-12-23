import {
  BaseEdge,
  getSmoothStepPath,
  Position,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { use } from 'react'
import { COLUMN_GAP } from './bracketLayout'
import { HighlightedPlayerContext } from './HighlightedPlayerContext'

export type AdvanceEdge = Edge<
  { winner: string | null; isConditional: boolean },
  'advance'
>

function strokeColor(winner: string | null, player: string | null): string {
  if (winner && winner === player) return 'var(--primary)'
  if (winner && !player) return 'var(--muted-foreground)'
  return 'var(--border)'
}

export default function BracketEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<AdvanceEdge>) {
  const { player } = use(HighlightedPlayerContext)
  const winner = data?.winner ?? null
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    offset: 0,
    centerX: targetX - COLUMN_GAP / 2,
    borderRadius: 4,
  })

  return (
    <BaseEdge
      path={path}
      style={{
        stroke: strokeColor(winner, player),
        strokeWidth: winner && winner === player ? 2 : 1.5,
        strokeDasharray: data?.isConditional ? '4 4' : undefined,
      }}
    />
  )
}
