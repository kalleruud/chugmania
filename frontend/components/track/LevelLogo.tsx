import type { TrackLevel } from '@backend/database/schema'
import { twMerge } from 'tailwind-merge'

type LevelLogoProps = {
  level: TrackLevel | null
  className?: string
}

export default function LevelLogo({
  level,
  className,
}: Readonly<LevelLogoProps>) {
  if (!level || level === 'custom') return null

  return (
    <img
      src={`/levels/${level}.svg`}
      alt={level}
      title={level}
      className={twMerge(
        'h-5 w-auto shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.85)]',
        level === 'black' && 'drop-shadow-[0_0_2px_rgb(255_255_255/0.6)]',
        className
      )}
    />
  )
}
