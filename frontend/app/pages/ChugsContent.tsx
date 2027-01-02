import NoItems from '@/components/NoItems'
import { PageHeader } from '@/components/PageHeader'
import {
  GapPart,
  NameCellPart,
  PositionBadgePart,
} from '@/components/timeentries/TimeEntryRow'
import { ViewMenu } from '@/components/timeentries/ViewMenu'
import { Skeleton } from '@/components/ui/skeleton'
import Podium from '@/components/user/Podium'
import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useView } from '@/hooks/useView'
import { shortName } from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import type { ChugTime } from '@common/models/chugTime'
import type { LeaderboardEntryGap } from '@common/models/timeEntry'
import { formatTime } from '@common/utils/time'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

function getChugGap(chugs: ChugTime[], index: number): LeaderboardEntryGap {
  const durationMs = chugs[index].durationMs
  return {
    position: index + 1,
    leader: durationMs - chugs[0].durationMs,
    previous: index > 0 ? durationMs - chugs[index - 1].durationMs : undefined,
  }
}

export default function ChugsContent({ home }: Readonly<{ home?: boolean }>) {
  const { users, chugTimes, isLoadingData } = useData()
  const { loggedInUser } = useAuth()
  const [view, setView] = useView('all')
  const mode = view.filter === 'best' ? 'best' : 'average'
  const gapType = view.gap
  const header = (
    <PageHeader
      title={loc.no.chugs.title}
      description={loc.no.chugs.description}
      to={home ? '/chugs' : undefined}>
      {!home && <ViewMenu chugs view={view} onChange={setView} />}
    </PageHeader>
  )

  if (isLoadingData) {
    return (
      <div className='flex flex-col'>
        {header}
        <div className='overflow-clip rounded-sm'>
          <Skeleton className='h-12 w-full rounded-none' />
          <Skeleton className='h-12 w-full rounded-none' />
          <Skeleton className='h-12 w-full rounded-none' />
        </div>
      </div>
    )
  }

  const chugs = chugTimes[mode]
    .filter(chug => users.some(u => u.id === chug.user))
    .slice(0, home ? 3 : undefined)

  const podium = chugs.slice(0, 3).flatMap((chug, index) => {
    const user = users.find(u => u.id === chug.user)
    if (!user) return []
    return [
      {
        user,
        rank: index + 1,
        detail: (
          <>
            {formatTime(chug.durationMs, true)}
            <div className='font-normal'>
              <GapPart gap={getChugGap(chugs, index)} gapType={gapType} />
            </div>
          </>
        ),
      },
    ]
  })

  return (
    <div className={home ? 'section' : undefined}>
      {header}
      <div className={home ? '' : 'section'}>
        {chugs.length === 0 ? (
          <NoItems />
        ) : (
          <div className='flex flex-col gap-4'>
            <Podium entries={podium} compact={home} />
            {chugs.length > podium.length && (
              <div className='panel flex flex-col divide-y'>
                {chugs.slice(podium.length).map((chug, restIndex) => {
                  const index = restIndex + podium.length
                  const user = users.find(u => u.id === chug.user)
                  const gap = getChugGap(chugs, index)
                  return (
                    <Link
                      key={chug.user}
                      to={`/users/${chug.user}`}
                      className={twMerge(
                        'flex items-center gap-4 rounded-md px-4 py-3 transition-colors duration-150 hover:bg-foreground/5',
                        chug.user === loggedInUser?.id && 'bg-foreground/3'
                      )}>
                      <PositionBadgePart
                        position={gap.position}
                        status='completed'
                      />
                      <NameCellPart name={shortName(user)} />
                      <span className='mr-auto' />
                      <GapPart gap={gap} gapType={gapType} />
                      <span className='metric'>
                        {formatTime(chug.durationMs, true)}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
