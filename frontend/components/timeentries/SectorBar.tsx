import loc from '@common/locale/locales'
import type { EntrySector, SectorKind } from '@common/models/minimap'
import { formatTime } from '@common/utils/time'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'

const sectorClassNames: Record<SectorKind, string> = {
  global: 'bg-global-best',
  personal: 'bg-personal-best',
  slower: 'bg-sector-slower',
}

type SectorBarProps = {
  sectors: EntrySector[]
  lengths: number[]
  showLap: boolean
} & ComponentProps<'div'>

export default function SectorBar({
  sectors,
  lengths,
  showLap,
  className,
  ...props
}: Readonly<SectorBarProps>) {
  return (
    <div className={twMerge('flex items-center gap-1', className)} {...props}>
      {sectors.map((sector, index) => (
        <Tooltip key={index}>
          <TooltipTrigger asChild>
            <span
              className='flex h-4 min-w-0 flex-1 items-center'
              style={{
                flexGrow:
                  lengths.length === sectors.length ? lengths[index] : 1,
              }}>
              <span
                className={twMerge(
                  'h-1.5 w-full rounded-full bg-muted-foreground/40',
                  sector && sectorClassNames[sector.kind]
                )}
              />
            </span>
          </TooltipTrigger>
          <TooltipContent className='font-f1-italic tabular-nums'>
            {loc.no.tracks.minimap.sector(index + 1)}{' '}
            {sector ? formatTime(sector.durationMs, true) : '–'}
            {sector && showLap && ` · ${loc.no.tracks.minimap.lap(sector.lap)}`}
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}
