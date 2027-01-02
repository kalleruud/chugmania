import { cn } from 'cn'
import { Progress } from './ui/progress'

type ProgressSegment = {
  label: string
  value: number
  total?: number
  colorClassName?: string
}

const defaultColors = ['*:bg-going', '*:bg-maybe', '*:bg-primary']
export default function SegmentedProgress({
  segments,
}: Readonly<{ segments: ProgressSegment[] }>) {
  return (
    <div className='flex gap-1'>
      {segments.map((segment, index) => {
        const total = segment.total ?? segment.value
        if (total <= 0) return null
        const percent = Math.min(
          100,
          Math.max(0, (segment.value / total) * 100)
        )
        const count =
          segment.total === undefined
            ? `${segment.value}`
            : `${segment.value}/${total}`

        return (
          <div
            key={segment.label}
            className='relative min-w-fit'
            style={{ flex: total }}>
            <Progress
              value={percent}
              aria-valuenow={percent}
              aria-label={segment.label}
              aria-valuetext={count}
              className={cn(
                'rounded-xs bg-muted',
                segment.colorClassName ??
                  defaultColors[index % defaultColors.length]
              )}
            />
            <span aria-hidden className='mt-1 block truncate text-xs'>
              {segment.label}{' '}
              <span className='font-kh-interface text-muted-foreground'>
                {count}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
