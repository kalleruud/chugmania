import { useActiveEntries } from '@/hooks/useActiveEntries'
import loc from '@common/locale/locales'
import { isInactiveFinalReset } from '@common/utils/tournament'
import {
  Controls,
  Position,
  ReactFlow,
  type NodeHandle,
  type ReactFlowProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useState } from 'react'
import BracketEdge, { type AdvanceEdge } from './BracketEdge'
import BracketHeadingNode, { type HeadingNode } from './BracketHeadingNode'
import {
  CARD,
  HEADING,
  getCurrentBracketMatch,
  layoutBracket,
  type BracketMatch,
} from './bracketLayout'
import BracketMatchNode, { type MatchNode } from './BracketMatchNode'
import { HighlightedPlayerContext } from './HighlightedPlayerContext'

type BracketNode = MatchNode | HeadingNode

const nodeTypes = { match: BracketMatchNode, heading: BracketHeadingNode }
const edgeTypes = { advance: BracketEdge }
const HANDLES: NodeHandle[] = [
  { type: 'target', position: Position.Left, x: 0, y: CARD.height / 2 },
  {
    type: 'source',
    position: Position.Right,
    x: CARD.width,
    y: CARD.height / 2,
  },
]
const LOCKED: ReactFlowProps<BracketNode, AdvanceEdge> = {
  nodesDraggable: false,
  nodesConnectable: false,
  nodesFocusable: false,
  edgesFocusable: false,
  elementsSelectable: false,
  disableKeyboardA11y: true,
  deleteKeyCode: null,
  selectionKeyCode: null,
  multiSelectionKeyCode: null,
  panActivationKeyCode: null,
  zoomActivationKeyCode: null,
  zoomOnDoubleClick: false,
}
const PAN_MARGIN = 80

export default function BracketCanvas({
  matches,
  fullscreen = false,
}: Readonly<{ matches: BracketMatch[]; fullscreen?: boolean }>) {
  const [player, setPlayer] = useState<string | null>(null)
  const { getNow } = useActiveEntries()
  const layout = layoutBracket(matches)
  const current = getCurrentBracketMatch(
    matches,
    match => !!getNow('match', match.id)
  )
  const currentX = layout.cards.find(card => card.match === current)?.x ?? 0

  const nodes: BracketNode[] = [
    ...layout.headings.map<HeadingNode>(({ id, text, isLane, x, y }) => ({
      id,
      type: 'heading',
      position: { x, y },
      ...HEADING,
      measured: HEADING,
      data: { text, isLane },
    })),
    ...layout.cards.map<MatchNode>(({ match, x, y }) => ({
      id: match.id,
      type: 'match',
      position: { x, y },
      ...CARD,
      measured: CARD,
      handles: HANDLES,
      data: { match },
    })),
  ]
  const edges = layout.edges.map<AdvanceEdge>(({ id, source, target }) => ({
    id,
    type: 'advance',
    source: source.id,
    target: target.id,
    data: {
      winner: source.winner,
      isConditional: isInactiveFinalReset(target),
    },
  }))

  if (fullscreen)
    return (
      <HighlightedPlayerContext value={{ player, setPlayer }}>
        <ReactFlow
          key={`${layout.width}x${layout.height}`}
          {...LOCKED}
          ariaLabelConfig={{
            'controls.ariaLabel': loc.no.tournament.bracketControls,
            'controls.zoomIn.ariaLabel': loc.no.tournament.zoomIn,
            'controls.zoomOut.ariaLabel': loc.no.tournament.zoomOut,
            'controls.fitView.ariaLabel': loc.no.tournament.fitBracket,
          }}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          minZoom={0.25}
          maxZoom={2}
          translateExtent={[
            [-PAN_MARGIN, -PAN_MARGIN],
            [layout.width + PAN_MARGIN, layout.height + PAN_MARGIN],
          ]}
          fitView
          fitViewOptions={{ maxZoom: 1.5 }}
          attributionPosition='bottom-center'
          className='bg-transparent!'>
          <Controls showInteractive={false} position='bottom-left' />
        </ReactFlow>
      </HighlightedPlayerContext>
    )

  return (
    <HighlightedPlayerContext value={{ player, setPlayer }}>
      <div
        ref={element => {
          if (element && !element.dataset.positioned) {
            element.dataset.positioned = 'true'
            element.scrollLeft = currentX
          }
        }}
        className='overflow-x-auto overscroll-x-contain'>
        <div style={{ width: layout.width, height: layout.height + 20 }}>
          <ReactFlow
            {...LOCKED}
            className='bg-transparent! [&_.react-flow\_\_pane]:touch-auto!'
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            minZoom={1}
            maxZoom={1}
            panOnDrag={false}
            zoomOnScroll={false}
            zoomOnPinch={false}
            preventScrolling={false}
            attributionPosition='bottom-left'
          />
        </div>
      </div>
    </HighlightedPlayerContext>
  )
}
