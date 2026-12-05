import loc from '@common/locale/locales'
import type { AchievementType } from '@common/models/achievement'
import { twMerge } from 'tailwind-merge'

type AchievementIconProps = {
  type: AchievementType
  locked?: boolean
  className?: string
}

export default function AchievementIcon({
  type,
  locked,
  className,
}: Readonly<AchievementIconProps>) {
  return (
    <img
      src={`/achievements/${type}.svg`}
      alt={loc.no.achievement.names[type]}
      className={twMerge(
        'size-14 shrink-0',
        locked && 'opacity-40 grayscale',
        className
      )}
    />
  )
}
