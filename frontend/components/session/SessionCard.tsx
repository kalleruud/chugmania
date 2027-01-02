import Markdown from '@/components/Markdown'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useRelativeTime } from '@/hooks/useRelativeTime'
import { getGoogleMapsUrl } from '@/lib/maps'
import loc from '@common/locale/locales'
import {
  formatDateWithYear,
  formatTimeOnly,
  getSessionDate,
  isOngoing,
  isPast,
} from '@common/utils/date'
import {
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  QuestionMarkCircleIcon,
  XCircleIcon,
} from '@heroicons/react/24/solid'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { DateTime } from 'luxon'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import type { SessionComponentProps } from './SessionRow'

const statusIcons = {
  cancelled: XCircleIcon,
  confirmed: CheckCircleIcon,
  tentative: QuestionMarkCircleIcon,
}

export default function SessionCard({
  item: session,
  className,
  hideLink,
  children,
}: Readonly<SessionComponentProps>) {
  const StatusIcon = statusIcons[session.status]
  const mapsUrl = getGoogleMapsUrl(session.location)
  const date = session.date
    ? DateTime.fromJSDate(new Date(session.date), {
        zone: 'Europe/Oslo',
      }).setLocale('nb')
    : null
  const distance = useRelativeTime({ date: getSessionDate(session) })
  const address = mapsUrl && (
    <Button
      asChild
      variant='ghost'
      size='sm'
      className='relative -mx-2 h-auto max-w-full min-w-0 shrink justify-start whitespace-normal'>
      <a href={mapsUrl} target='_blank' rel='noopener noreferrer'>
        <MapPinIcon data-icon='inline-start' />
        <span className='wrap-anywhere'>{session.location}</span>
        <ExternalLink
          data-icon='inline-end'
          className='text-muted-foreground'
        />
      </a>
    </Button>
  )
  const calendar = (
    <div className='metric grid size-16 shrink-0 overflow-hidden rounded-sm bg-foreground text-center text-background desktop:size-20'>
      <span className='grid h-5 place-content-center bg-primary text-xs text-primary-foreground desktop:h-6'>
        {date?.toFormat('MMM').replace('.', '') ?? 'Dato'}
      </span>
      <span className='text-3xl desktop:text-4xl'>{date?.day ?? '?'}</span>
    </div>
  )
  let statusLabel: string = loc.no.session.statusOptions[session.status]
  if (isOngoing(session)) statusLabel = 'Pågår'
  if (isPast(session) && session.status !== 'cancelled')
    statusLabel = 'Avsluttet'
  const name = (
    <h1
      className={twMerge(
        'min-w-0 flex-1 wrap-anywhere',
        hideLink ? 'max-md:text-xl' : 'text-lg desktop:text-2xl',
        session.status === 'cancelled' && 'line-through'
      )}>
      {session.name}
    </h1>
  )
  const description = session.description && (
    <Markdown
      className={twMerge(
        'text-muted-foreground [&_a]:relative',
        !hideLink && 'line-clamp-2 text-sm'
      )}>
      {session.description}
    </Markdown>
  )
  if (!hideLink)
    return (
      <Card className='relative flex-row flex-wrap items-start gap-4 p-4 transition-colors duration-100 hover:bg-accent/50 desktop:items-center desktop:gap-5'>
        <Link
          to={'/sessions/' + session.id}
          aria-label={session.name}
          className='absolute inset-0'
        />
        {calendar}
        <div className='grid min-w-0 flex-1 gap-1'>
          {name}
          <div className='flex flex-wrap items-center gap-x-3'>
            {date ? distance : loc.no.session.datePoll.pendingDate}
            {address}
          </div>
          {description}
        </div>
        <div className='relative max-desktop:w-full max-desktop:*:w-full'>
          {children}
        </div>
        <ArrowRight className='hidden size-4 desktop:block' />
      </Card>
    )
  return (
    <section
      className={twMerge(
        'section grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 pt-0 desktop:grid-cols-[auto_minmax(0,1fr)_320px] desktop:gap-x-6',
        className
      )}>
      {calendar}
      {name}
      {description && (
        <div className='col-span-full desktop:col-start-2 desktop:col-end-3'>
          {description}
        </div>
      )}
      <div className='col-span-full grid gap-2 text-base desktop:col-start-3 desktop:row-span-3 desktop:row-start-1 desktop:rounded-sm desktop:border desktop:bg-card desktop:p-4'>
        <div className='flex items-center gap-2'>
          {isOngoing(session) ? (
            <span className='live-dot' />
          ) : (
            <StatusIcon className='size-4' />
          )}
          {statusLabel}
        </div>
        <div className='flex items-center gap-2 first-letter:uppercase'>
          <ClockIcon className='size-4' />
          {session.date
            ? formatDateWithYear(session.date) +
              ', ' +
              formatTimeOnly(session.date)
            : loc.no.session.datePoll.pendingDate}
        </div>
        {address}
      </div>
      <div className='col-span-full flex flex-wrap items-center gap-2 desktop:col-start-2 desktop:col-end-3'>
        {children}
      </div>
    </section>
  )
}
