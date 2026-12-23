import { twMerge } from 'tailwind-merge'
import type { BracketPageLayout } from './bracketLayout'

const WIDTH = 28
const CORNER = 4
const ARROW = 4

function getPath(fromY: number, toY: number): string {
  const arrow = `m${-ARROW} ${-ARROW}l${ARROW} ${ARROW}l${-ARROW} ${ARROW}`
  const distance = toY - fromY
  if (Math.abs(distance) < 1) return `M0 ${fromY}H${WIDTH - 1}${arrow}`
  const middle = WIDTH / 2
  const corner = Math.min(CORNER, Math.abs(distance) / 2)
  const bend = Math.sign(distance) * corner
  return [
    `M0 ${fromY}H${middle - corner}`,
    `Q${middle} ${fromY} ${middle} ${fromY + bend}`,
    `V${toY - bend}`,
    `Q${middle} ${toY} ${middle + corner} ${toY}`,
    `H${WIDTH - 1}${arrow}`,
  ].join('')
}

export default function BracketPageConnectors({
  connectors,
  isVisible,
}: Readonly<{
  connectors: BracketPageLayout['connectors']
  isVisible: boolean
}>) {
  return (
    <svg
      aria-hidden
      width={WIDTH}
      className={twMerge(
        'absolute top-0 -left-5 h-full fill-none stroke-muted-foreground transition-opacity ease-in-out motion-reduce:transition-none',
        isVisible
          ? 'opacity-100 delay-300 duration-300'
          : 'opacity-0 duration-150'
      )}>
      {connectors.map(({ id, fromY, toY }) => (
        <path key={id} d={getPath(fromY, toY)} strokeWidth={1.5} />
      ))}
    </svg>
  )
}
