import type { Node, NodeProps } from '@xyflow/react'
import { CARD } from './bracketLayout'

export type HeadingNode = Node<{ text: string; isLane: boolean }, 'heading'>

export default function BracketHeadingNode({
  data: { text, isLane },
}: NodeProps<HeadingNode>) {
  if (isLane)
    return (
      <h4 className='font-f1 font-bold whitespace-nowrap uppercase'>{text}</h4>
    )
  return (
    <p
      style={{ width: CARD.width }}
      className='truncate text-xs text-muted-foreground'>
      {text}
    </p>
  )
}
