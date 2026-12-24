import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { BracketMatch } from './bracketLayout'
import BracketMatchCard from './BracketMatchCard'

export type MatchNode = Node<{ match: BracketMatch }, 'match'>

const HANDLE_CLASS = 'invisible size-0! min-h-0! min-w-0! border-0!'

export default function BracketMatchNode({
  data: { match },
}: NodeProps<MatchNode>) {
  return (
    <>
      <Handle
        type='target'
        position={Position.Left}
        isConnectable={false}
        className={HANDLE_CLASS}
      />
      <BracketMatchCard match={match} />
      <Handle
        type='source'
        position={Position.Right}
        isConnectable={false}
        className={HANDLE_CLASS}
      />
    </>
  )
}
