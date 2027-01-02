import NoItems from '@/components/NoItems'
import { PageHeader } from '@/components/PageHeader'
import {
  GapPart,
  NameCellPart,
  PositionBadgePart,
} from '@/components/timeentries/TimeEntryRow'
import { ViewMenu } from '@/components/timeentries/ViewMenu'
import { Card } from '@/components/ui/card'
import { Item } from '@/components/ui/item'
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
    <div className={home ? 'section' : 'chug-standings'}>
      {header}
      <div className={home ? '' : 'section'}>
        {chugs.length === 0 ? (
          <NoItems />
        ) : (
          <div className='flex flex-col gap-4'>
            <Podium entries={podium} compact={home} />
            {chugs.length > podium.length && (
              <Card className='gap-0 py-0'>
                {chugs.slice(podium.length).map((chug, restIndex) => {
                  const index = restIndex + podium.length
                  const user = users.find(u => u.id === chug.user)
                  const gap = getChugGap(chugs, index)
                  return (
                    <Item
                      asChild
                      key={chug.user}
                      className='chug-row'
                      data-current={chug.user === loggedInUser?.id}>
                      <Link to={`/users/${chug.user}`}>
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
                    </Item>
                  )
                })}
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
