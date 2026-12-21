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
import { Check, LayoutGrid, LockKeyhole } from 'lucide-react'
import { useState, type ComponentProps, type ReactElement } from 'react'
import { twMerge } from 'tailwind-merge'
import { Button } from '../ui/button'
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

function AchievementTooltip({
  type,
  children,
}: Readonly<{ type: AchievementType; children: ReactElement }>) {
  const [open, setOpen] = useState(false)
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        asChild
        onClick={event => {
          event.preventDefault()
          setOpen(true)
        }}>
        {children}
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

type UserAchievementsProps = {
  user: UserInfo['id']
} & ComponentProps<'section'>

export default function UserAchievements({
  user,
  className,
  ...props
}: Readonly<UserAchievementsProps>) {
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

  return (
    <section
      aria-label={labels.title}
      className={twMerge(
        'mx-auto flex w-full max-w-sm flex-col items-center gap-2',
        className
      )}
      {...props}>
      <div className='flex flex-wrap items-center justify-center'>
        {rows
          .filter(row => row.earned)
          .map(({ type }) => (
            <AchievementTooltip key={type} type={type}>
              <Button variant='ghost' size='icon-sm'>
                <AchievementIcon type={type} className='size-6' />
              </Button>
            </AchievementTooltip>
          ))}
        <Dialog>
          <Tooltip>
            <TooltipTrigger asChild>
              <DialogTrigger asChild>
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label={labels.showAll}
                  className='text-muted-foreground'>
                  <LayoutGrid />
                </Button>
              </DialogTrigger>
            </TooltipTrigger>
            <TooltipContent>{labels.showAll}</TooltipContent>
          </Tooltip>
          <DialogContent className='flex max-h-[85dvh] flex-col gap-2 overflow-hidden p-4 sm:p-6'>
            <div className='shrink-0 pr-8'>
              <DialogTitle>{labels.title}</DialogTitle>
              <DialogDescription>
                {labels.count(held.size, rows.length)}
              </DialogDescription>
            </div>
            <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
              <table
                className='w-full text-left text-xs'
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
                              'size-7',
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
        </Dialog>
      </div>
      {closest?.progress && (
        <AchievementTooltip type={closest.type}>
          <button
            type='button'
            className='flex w-full cursor-default items-center gap-2 rounded-md px-3 text-left text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring'>
            <AchievementIcon
              type={closest.type}
              className='size-6 opacity-50'
            />
            <div className='flex flex-1 flex-col gap-1'>
              <div className='flex justify-between gap-2'>
                <span className='font-f1 font-bold'>
                  {labels.names[closest.type]}
                </span>
                <span className='text-muted-foreground tabular-nums'>
                  {closest.progress.value}/{closest.progress.target}
                </span>
              </div>
              <Progress
                className='h-1.5'
                aria-label={labels.descriptions[closest.type]}
                value={completion(closest.progress) * 100}
              />
            </div>
          </button>
        </AchievementTooltip>
      )}
    </section>
  )
}
