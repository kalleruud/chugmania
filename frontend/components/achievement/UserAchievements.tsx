import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import {
  ACHIEVEMENT_TYPES,
  EMPTY_STATS,
  getAchievementProgress,
  type AchievementProgress,
  type AchievementType,
} from '@common/models/achievement'
import type { UserInfo } from '@common/models/user'
import { Check, LockKeyhole } from 'lucide-react'
import { type ReactElement } from 'react'
import { twMerge } from 'tailwind-merge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog'
import { Progress } from '../ui/progress'
import { Spinner } from '../ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import AchievementIcon from './AchievementIcon'

const labels = loc.no.achievement

function completion(progress?: AchievementProgress) {
  return progress?.target ? progress.value / progress.target : 0
}

function AchievementTrigger({
  type,
  children,
}: Readonly<{ type: AchievementType; children: ReactElement }>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <DialogTrigger asChild>{children}</DialogTrigger>
      </TooltipTrigger>
      <TooltipContent className='max-w-60 text-center'>
        <strong className='block'>{labels.names[type]}</strong>
        {labels.descriptions[type]}
      </TooltipContent>
    </Tooltip>
  )
}

function Status({
  earned,
  progress,
}: {
  earned: boolean
  progress?: AchievementProgress
}) {
  if (earned)
    return (
      <Check
        className='ml-auto size-4 text-green-500'
        aria-label={labels.earned}
        role='img'
      />
    )
  if (!progress?.target)
    return (
      <LockKeyhole
        className='ml-auto size-4 text-muted-foreground'
        aria-label={labels.locked}
        role='img'
      />
    )
  return (
    <>
      {progress.value}/{progress.target}
    </>
  )
}

export default function UserAchievements({
  user,
}: Readonly<{ user: UserInfo['id'] }>) {
  const { achievements, isLoadingData } = useData()
  if (isLoadingData) return <Spinner className='size-4' />

  const held = new Set(
    achievements.earned.filter(a => a.user === user).map(a => a.type)
  )
  const stats = achievements.stats[user] ?? EMPTY_STATS
  const rows = ACHIEVEMENT_TYPES.map(type => ({
    type,
    earned: held.has(type),
    progress: getAchievementProgress(type, stats, achievements.eligibleTracks),
  })).toSorted((a, b) =>
    labels.names[a.type].localeCompare(labels.names[b.type])
  )
  const closest = rows
    .filter(row => !row.earned && completion(row.progress) > 0)
    .toSorted((a, b) => completion(b.progress) - completion(a.progress))
    .at(0)
  if (held.size === 0 && !closest) return undefined

  return (
    <section aria-label={labels.title} className='section'>
      <Dialog>
        <div className='toolbar mb-6'>
          <h2>{labels.title}</h2>
          <span className='font-kh-interface text-sm text-muted-foreground uppercase'>
            {held.size} oppnådd
          </span>
        </div>
        <div className='grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] items-start gap-x-2 gap-y-5 desktop:grid-cols-[repeat(auto-fill,minmax(92px,1fr))]'>
          {rows
            .filter(row => row.earned || row === closest)
            .map(({ type, earned, progress }) => (
              <AchievementTrigger key={type} type={type}>
                <button className='grid justify-items-center gap-2 rounded text-center text-sm leading-tight hover:bg-muted'>
                  <AchievementIcon
                    type={type}
                    className={
                      earned
                        ? 'size-14 desktop:size-16'
                        : 'size-14 opacity-40 desktop:size-16'
                    }
                  />
                  {labels.names[type]}
                  {!earned && progress && (
                    <>
                      <Progress
                        className='h-1 w-12'
                        value={completion(progress) * 100}
                      />
                      {progress.value}/{progress.target}
                    </>
                  )}
                </button>
              </AchievementTrigger>
            ))}
          <DialogContent className='flex max-h-[85dvh] flex-col gap-2 overflow-hidden p-4 sm:p-6'>
            <div className='shrink-0 pr-8'>
              <DialogTitle>{labels.title}</DialogTitle>
              <DialogDescription>
                {labels.count(held.size, rows.length)}
              </DialogDescription>
            </div>
            <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
              <table
                className='w-full text-left text-sm'
                aria-label={labels.title}>
                <thead className='sr-only'>
                  <tr>
                    <th>{labels.title}</th>
                    <th>{labels.status}</th>
                  </tr>
                </thead>
                <tbody className='divide-y'>
                  {rows.map(({ type, earned, progress }) => (
                    <tr key={type}>
                      <th
                        scope='row'
                        className='py-2 pr-2 font-normal wrap-anywhere'>
                        <div className='flex items-center gap-3'>
                          <AchievementIcon
                            type={type}
                            className={twMerge(
                              'size-11',
                              !earned && 'opacity-40'
                            )}
                          />
                          <div>
                            <span className='block font-f1 font-bold'>
                              {labels.names[type]}
                            </span>
                            <span className='text-muted-foreground'>
                              {labels.descriptions[type]}
                            </span>
                          </div>
                        </div>
                      </th>
                      <td className='pr-1 text-right whitespace-nowrap tabular-nums'>
                        <Status earned={earned} progress={progress} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DialogContent>
        </div>
      </Dialog>
    </section>
  )
}
