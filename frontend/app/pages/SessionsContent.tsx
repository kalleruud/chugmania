import {
  copyToClipboard,
  getOwnActiveTokens,
  isAtTokenLimit,
} from '@/components/apiToken/apiTokens'
import TokenLimitDialog from '@/components/apiToken/TokenLimitDialog'
import TokenValueDialog from '@/components/apiToken/TokenValueDialog'
import type { Grouping } from '@/components/grouped-list/grouping'
import {
  byMonth,
  byWeek,
  byYear,
} from '@/components/grouped-list/groupings/date'
import { PageHeader } from '@/components/PageHeader'
import { SeeMoreLink } from '@/components/SeeMoreLink'
import SessionsList from '@/components/session/SessionsList'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import { CALENDAR_TOKEN_NAME } from '@common/models/apiToken'
import type { SessionWithSignups } from '@common/models/session'
import {
  getSessionDate,
  isOngoing,
  isPast,
  isUpcoming,
} from '@common/utils/date'
import { tryCatchAsync } from '@common/utils/try-catch'
import { CalendarIcon } from '@heroicons/react/24/solid'
import { Copy } from 'lucide-react'
import { useEffect, useState, type ComponentProps } from 'react'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'

const sessionGroupings = {
  year: byYear(getSessionDate),
  month: byMonth(getSessionDate),
  week: byWeek(getSessionDate),
} satisfies Record<string, Grouping<SessionWithSignups>>

type SessionGroupingKey = keyof typeof sessionGroupings

const ARCHIVE_TOTAL_LIMIT = 10
const RECENT_SESSIONS_LIMIT = 1

export function SessionsContent({
  className,
  showLink,
  ...props
}: Readonly<{ showLink?: boolean } & ComponentProps<'div'>>) {
  const { sessions } = useData()

  const [archiveGrouping, setArchiveGrouping] =
    useState<SessionGroupingKey>('year')

  const upcomingSessions = sessions?.filter(isUpcoming) ?? []
  const pastSessions = sessions?.filter(isPast) ?? []
  const archivedSessions = pastSessions.toSorted(
    (a, b) => getSessionDate(b).getTime() - getSessionDate(a).getTime()
  )
  const ongoingSessions = sessions?.filter(isOngoing) ?? []

  return (
    <div className={twMerge('flex flex-col gap-2', className)} {...props}>
      <PageHeader
        title={loc.no.session.title}
        description={loc.no.session.description}
        to={showLink ? '/sessions' : undefined}
        Icon={CalendarIcon}
      />

      <SubscribeButton className='w-full' />
      {ongoingSessions.length > 0 && (
        <SessionsList
          header={loc.no.session.status.ongoing}
          sessions={ongoingSessions}
          hideCreate
          featured
        />
      )}
      <SessionsList
        header={loc.no.session.status.upcoming}
        sessions={upcomingSessions}
      />
      {!showLink && (
        <SessionsList
          className='rounded-sm border bg-background p-2 pt-4'
          header={loc.no.session.past}
          sessions={archivedSessions}
          grouping={sessionGroupings[archiveGrouping]}
          totalLimit={ARCHIVE_TOTAL_LIMIT}
          hideCreate
          actions={
            <ArchiveGroupingSelect
              value={archiveGrouping}
              onChange={setArchiveGrouping}
            />
          }
        />
      )}
      {showLink && (
        <SessionsList
          className='opacity-75'
          header={loc.no.session.previous}
          sessions={archivedSessions.slice(0, RECENT_SESSIONS_LIMIT)}
          hideCreate
        />
      )}
      {showLink && <SeeMoreLink to='/sessions' />}
    </div>
  )
}

function ArchiveGroupingSelect({
  value,
  onChange,
}: Readonly<{
  value: SessionGroupingKey
  onChange: (value: SessionGroupingKey) => void
}>) {
  const options = Object.keys(sessionGroupings) as SessionGroupingKey[]

  return (
    <Select
      value={value}
      onValueChange={next => {
        const option = options.find(key => key === next)
        if (option) onChange(option)
      }}>
      <SelectTrigger size='sm' className='mb-2'>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(key => (
          <SelectItem key={key} value={key}>
            {loc.no.common.groupBy[key]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type CalendarAction = 'subscribe' | 'copy'

export function SubscribeButton({
  className,
}: Readonly<{ className?: string }>) {
  const { loggedInUser } = useAuth()
  const { apiTokens } = useData()
  const { socket } = useConnection()
  const [pending, setPending] = useState<CalendarAction>()
  const [manualUrl, setManualUrl] = useState<string>()
  const calendar = loc.no.session.calendar
  const ownActive = loggedInUser
    ? getOwnActiveTokens(apiTokens, loggedInUser)
    : []
  const needsSlot =
    !!loggedInUser &&
    isAtTokenLimit(apiTokens, loggedInUser) &&
    !ownActive.some(token => token.name === CALENDAR_TOKEN_NAME)

  const handleCalendar = async (
    action: CalendarAction
  ): Promise<string | undefined> => {
    const { data: response, error } = await tryCatchAsync(
      socket.emitWithAck('get_calendar_url', {
        type: 'CalendarUrlRequest',
      })
    )
    if (error) {
      toast.error(loc.no.error.messages.connection_failed(error))
      return
    }
    if (!response.success) {
      toast.error(response.message)
      return
    }
    if (response.created) toast.success(loc.no.apiTokens.calendarCreated)
    const url = `${globalThis.location.origin}${response.path}`
    if (action === 'copy') {
      return (await copyToClipboard(url, calendar.copied)) ? undefined : url
    }
    globalThis.location.assign(url.replace(/^https?:\/\//, 'webcal://'))
  }

  const ready = !!loggedInUser && !!apiTokens && !needsSlot
  useEffect(() => {
    if (pending && ready)
      void handleCalendar(pending)
        .then(setManualUrl)
        .finally(() => setPending(undefined))
  }, [pending, ready])

  if (!loggedInUser) return undefined

  return (
    <>
      <ButtonGroup className={className} disabled={!apiTokens || !!pending}>
        <Button className='flex-1' onClick={() => setPending('subscribe')}>
          <CalendarIcon className='size-4' />
          {calendar.subscribe}
        </Button>
        <Button
          size='icon'
          className='relative w-10 before:absolute before:left-0 before:h-5 before:w-px before:bg-primary-foreground/40'
          title={calendar.copy}
          aria-label={calendar.copy}
          onClick={() => setPending('copy')}>
          <Copy />
        </Button>
      </ButtonGroup>
      <TokenLimitDialog
        open={!!pending && needsSlot}
        onOpenChange={open => !open && setPending(undefined)}
        tokens={ownActive}
      />
      <TokenValueDialog
        kind='calendar'
        value={manualUrl}
        onClose={() => setManualUrl(undefined)}
      />
    </>
  )
}
