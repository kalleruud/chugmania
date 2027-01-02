import {
  copyToClipboard,
  getOwnActiveTokens,
  isAtTokenLimit,
} from '@/components/apiToken/apiTokens'
import TokenLimitDialog from '@/components/apiToken/TokenLimitDialog'
import TokenValueDialog from '@/components/apiToken/TokenValueDialog'
import { SelectField } from '@/components/FormFields'
import GroupedList from '@/components/grouped-list/GroupedList'
import type { Grouping } from '@/components/grouped-list/grouping'
import {
  byMonth,
  byWeek,
  byYear,
} from '@/components/grouped-list/groupings/date'
import { PageHeader } from '@/components/PageHeader'
import CreateSession from '@/components/session/CreateSession'
import SessionCard from '@/components/session/SessionCard'
import { SessionRow } from '@/components/session/SessionRow'
import SessionSignupButton from '@/components/session/SessionSignupButton'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { useData } from '@/contexts/DataContext'
import { useRsvp } from '@/hooks/useRsvp'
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
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { twMerge } from 'tailwind-merge'

const sessionGroupings = {
  year: byYear(getSessionDate),
  month: byMonth(getSessionDate),
  week: byWeek(getSessionDate),
} satisfies Record<string, Grouping<SessionWithSignups>>

type SessionGroupingKey = keyof typeof sessionGroupings

export default function SessionsContent({
  home,
}: Readonly<{ home?: boolean }>) {
  const { sessions } = useData()

  const [archiveGrouping, setArchiveGrouping] =
    useState<SessionGroupingKey>('year')

  const upcomingSessions = sessions?.filter(isUpcoming) ?? []
  const pastSessions = sessions?.filter(isPast) ?? []
  const archivedSessions = pastSessions.toSorted(
    (a, b) => getSessionDate(b).getTime() - getSessionDate(a).getTime()
  )
  const ongoingSessions = sessions?.filter(isOngoing) ?? []

  const current = [...ongoingSessions, ...upcomingSessions].toSorted(
    (a, b) => getSessionDate(a).getTime() - getSessionDate(b).getTime()
  )
  const featured = current.find(s => s.status !== 'cancelled') ?? current.at(0)
  const rsvp = useRsvp(featured)
  const others = current.filter(s => s !== featured).reverse()
  return (
    <div className={home ? 'section' : undefined}>
      <PageHeader
        title={loc.no.session.title}
        description={loc.no.session.description}
        to={home ? '/sessions' : undefined}>
        {!home && (
          <div className='flex flex-wrap gap-2'>
            <SubscribeButton />
            <CreateSession />
          </div>
        )}
      </PageHeader>
      <div className={twMerge('grid gap-2', !home && 'section')}>
        {!home && (
          <div className='toolbar mb-4'>
            <h2>Kommer</h2>
            <span className='metric'>{current.length}</span>
          </div>
        )}
        <div className='grid gap-2 desktop:grid-cols-3'>
          {(home ? others.slice(-3) : others).map((item, i, items) => (
            <SessionRow
              key={item.id}
              item={item}
              className={
                home && i < items.length - 1 ? 'max-desktop:hidden' : ''
              }
            />
          ))}
        </div>
        {featured && (
          <SessionCard item={featured}>
            <SessionSignupButton {...rsvp} />
          </SessionCard>
        )}
        {home && (
          <>
            <div className='grid gap-2 desktop:grid-cols-3'>
              {archivedSessions.slice(0, 3).map((item, i) => (
                <SessionRow
                  key={item.id}
                  item={item}
                  className={i ? 'max-desktop:hidden' : ''}
                />
              ))}
            </div>
            <div className='mt-2 grid gap-2 desktop:grid-cols-2'>
              <CreateSession home />
              <SubscribeButton className='w-full *:h-13 *:bg-transparent *:text-base' />
            </div>
          </>
        )}
      </div>
      {!home && (
        <section className='section'>
          <div className='toolbar mb-5'>
            <h2>{loc.no.session.past}</h2>
            <SelectField
              entries={loc.no.common.groupBy}
              value={archiveGrouping}
              onValueChange={setArchiveGrouping}
            />
          </div>
          <GroupedList
            items={archivedSessions}
            Row={SessionRow}
            getKey={session => session.id}
            rowProps={item => ({ item })}
            grouping={sessionGroupings[archiveGrouping]}
            totalLimit={20}
            itemsClassName='grid desktop:grid-cols-2'
          />
        </section>
      )}
    </div>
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
      socket.emitWithAck('get_calendar_url')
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
      <ButtonGroup className={className}>
        <Button
          variant='outline'
          className='flex-1 justify-start'
          disabled={!apiTokens || !!pending}
          onClick={() => setPending('subscribe')}>
          <CalendarIcon data-icon='inline-start' />
          {calendar.subscribe}
        </Button>
        <Button
          size='icon'
          variant='outline'
          title={calendar.copy}
          aria-label={calendar.copy}
          disabled={!apiTokens || !!pending}
          onClick={() => setPending('copy')}>
          <Copy data-icon='inline-start' />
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
