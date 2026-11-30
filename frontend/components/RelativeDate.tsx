import { useTimeAgoStrict } from '@/hooks/useTimeAgoStrict'
import { DEFAULT_LOCALE, DEFAULT_ZONE } from '@common/utils/date'
import { DateTime } from 'luxon'
import { twMerge } from 'tailwind-merge'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

type RelativeDateProps = {
  date: Date
  dateOnly?: boolean
  className?: string
}

export default function RelativeDate({
  date,
  dateOnly = false,
  className,
}: Readonly<RelativeDateProps>) {
  const relative = useTimeAgoStrict({ date })
  const formatted = DateTime.fromJSDate(date)
    .setZone(DEFAULT_ZONE)
    .setLocale(DEFAULT_LOCALE)
    .toLocaleString(
      dateOnly ? DateTime.DATE_FULL : DateTime.DATETIME_FULL_WITH_SECONDS
    )
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time
          dateTime={date.toISOString()}
          className={twMerge(
            'cursor-default tabular-nums underline decoration-muted-foreground/40 decoration-dotted underline-offset-4',
            className
          )}>
          {relative}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatted}</TooltipContent>
    </Tooltip>
  )
}
