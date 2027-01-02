import { useData } from '@/contexts/DataContext'
import { formatLength, sectorColor, sectorLengths } from '@/lib/minimap'
import loc from '@common/locale/locales'
import type { RoutePoint, SectorRecord } from '@common/models/minimap'
import { getUserFullName } from '@common/models/user'
import { formatTime } from '@common/utils/time'

type TrackSectorsProps = {
  route: RoutePoint[]
  sectors: SectorRecord[]
}

export default function TrackSectors({
  route,
  sectors,
}: Readonly<TrackSectorsProps>) {
  const { users } = useData()
  return (
    <div className='flex flex-col gap-1 max-desktop:order-last'>
      <span className='text-xs text-muted-foreground uppercase'>
        {loc.no.tracks.minimap.sectors}
      </span>
      {sectorLengths(route).map((length, index) => {
        const record = sectors.find(s => s.sector === index)
        const user = users?.find(u => u.id === record?.user)
        return (
          <div
            key={index}
            className='flex min-h-12 items-center gap-3 border-b bg-card pr-3 last:border-b-0'>
            <span
              className='w-1 shrink-0 self-stretch rounded-full'
              style={{
                backgroundColor: sectorColor(index),
              }}
            />
            <span className='w-8 font-f1 text-sm font-bold'>
              {loc.no.tracks.minimap.sector(index + 1)}
            </span>
            <span className='w-16 text-sm text-muted-foreground tabular-nums'>
              {formatLength(length)}
            </span>
            <span className='ml-auto min-w-0 truncate text-right text-sm text-muted-foreground'>
              {record &&
                (user ? getUserFullName(user) : loc.no.match.unknownUser)}
            </span>
            <span className='metric w-20 text-right tabular-nums'>
              {record ? formatTime(record.durationMs, true) : '–'}
            </span>
          </div>
        )
      })}
    </div>
  )
}
