import { Children, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'

export default function LeaderboardColumns({
  children,
  className,
  rows = false,
}: {
  children: ReactNode
  className?: string
  rows?: boolean
}) {
  const items = Children.toArray(children)
  const split = Math.ceil(items.length / 2)
  const column = rows
    ? 'min-w-0'
    : 'contents desktop:flex desktop:min-w-0 desktop:flex-col desktop:gap-4'
  return (
    <div
      className={twMerge(
        'grid grid-cols-1 items-start gap-x-4 desktop:grid-cols-2 [&>:only-child]:col-span-full',
        !rows && 'leaderboards gap-y-4',
        className
      )}>
      <div className={column}>{items.slice(0, split)}</div>
      {items.length > 1 && <div className={column}>{items.slice(split)}</div>}
    </div>
  )
}
