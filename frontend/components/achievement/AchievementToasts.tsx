import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import type { UnlockedAchievement } from '@common/models/achievement'
import { useEffect } from 'react'
import { toast } from 'sonner'
import AchievementIcon from './AchievementIcon'

export default function AchievementToasts() {
  const { socket } = useConnection()

  useEffect(() => {
    const onUnlocked = (unlocked: UnlockedAchievement[]) => {
      for (const { name, type } of unlocked) {
        const achievement = loc.no.achievement.names[type]
        toast(loc.no.achievement.unlocked(name, achievement), {
          description: loc.no.achievement.descriptions[type],
          icon: <AchievementIcon type={type} className='size-10' />,
          classNames: { icon: 'size-10! mr-2!' },
          duration: 8000,
        })
      }
    }
    socket.on('achievement_unlocked', onUnlocked)
    return () => {
      socket.off('achievement_unlocked', onUnlocked)
    }
  }, [socket])

  return undefined
}
