import loc from '@common/locale/locales'
import type { AchievementType } from '@common/models/achievement'
import { twMerge } from 'tailwind-merge'

type AchievementIconProps = {
  type: AchievementType
  className?: string
}

export default function AchievementIcon({
  type,
  className,
}: Readonly<AchievementIconProps>) {
  return (
    <img
      src={`/achievements/${type}.png`}
      loading='lazy'
      alt={loc.no.achievement.names[type]}
      className={twMerge('size-14 shrink-0', className)}
    />
  )
}
