import { Button } from '@/components/ui/button'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import { getTrackName, trackImageUrl, type Track } from '@common/models/track'
import { formatTime } from '@common/utils/time'
import { ArrowLeft, Beer, ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import FullscreenButton from './FullscreenButton'

type EntryHeroProps = {
  eyebrow: ReactNode
  track: Track | null | undefined
  sessionName?: string
  badges?: ReactNode
  actions?: ReactNode
  onBack: () => void
  children: ReactNode
}

export default function EntryHero({
  eyebrow,
  track,
  sessionName,
  badges,
  actions,
  onBack,
  children,
}: Readonly<EntryHeroProps>) {
  const imageUrl = track ? trackImageUrl(track) : undefined
  const [failedImageUrl, setFailedImageUrl] = useState<string>()
  const showImage = imageUrl !== undefined && imageUrl !== failedImageUrl

  return (
    <section className='relative isolate flex min-h-dvh flex-col overflow-hidden bg-background'>
      {showImage && (
        <img
          src={imageUrl}
          alt=''
          onError={() => setFailedImageUrl(imageUrl)}
          className='absolute inset-0 -z-20 size-full scale-110 object-cover opacity-35 blur-md'
        />
      )}
      <div className='absolute inset-0 -z-10 bg-linear-to-b from-background/70 via-background/85 to-background' />
      <div className='absolute inset-0 -z-10 bg-radial-[90%_70%_at_0%_100%] from-primary/25 to-transparent' />
      <div className='absolute inset-x-0 top-0 -z-10 h-1 bg-linear-to-r from-primary via-primary/60 to-transparent' />

      <header className='flex items-center gap-3 px-4 pt-safe-or-4 sm:px-8 sm:pt-safe-or-6'>
        <Button
          variant='ghost'
          size='icon-lg'
          onClick={onBack}
          aria-label={loc.no.entry.back}
          className='rounded-full text-muted-foreground'>
          <ArrowLeft className='size-5' />
        </Button>
        <div className='flex min-w-0 flex-1 flex-col'>
          <span className='truncate font-kh-interface text-lg tracking-tight tabular-nums sm:text-2xl'>
            <span className='text-primary'>#</span>
            {track ? getTrackName(track) : '000'}
          </span>
          {sessionName && (
            <span className='truncate text-xs text-muted-foreground sm:text-sm'>
              {sessionName}
            </span>
          )}
        </div>
        <div className='hidden items-center gap-2 sm:flex'>{badges}</div>
        {actions}
        <FullscreenButton />
      </header>

      <div className='flex flex-1 flex-col justify-center gap-[3vh] px-6 py-10 sm:px-[6vw]'>
        <div className='flex flex-wrap items-center gap-3'>
          <span className='h-6 w-1.5 -skew-x-12 bg-primary' />
          <span className='font-f1-bold text-sm tracking-widest text-muted-foreground uppercase sm:text-lg'>
            {eyebrow}
          </span>
          <div className='flex items-center gap-2 sm:hidden'>{badges}</div>
        </div>
        {children}
      </div>

      <button
        type='button'
        onClick={() =>
          document
            .getElementById('details')
            ?.scrollIntoView({ behavior: 'smooth' })
        }
        className='mx-auto mb-safe-or-6 flex flex-col items-center gap-1 text-xs tracking-widest text-muted-foreground uppercase transition-colors hover:text-foreground'>
        {loc.no.entry.details}
        <ChevronDown className='size-5 motion-safe:animate-bounce' />
      </button>
    </section>
  )
}

export function FitText({
  length,
  max,
  ratio,
  className,
  children,
}: Readonly<{
  length: number
  max: string
  ratio: number
  className?: string
  children: ReactNode
}>) {
  return (
    <div className='@container w-full min-w-0'>
      <div
        className={twMerge('leading-[0.95] whitespace-nowrap', className)}
        style={{
          fontSize: `min(${max}, ${ratio / Math.max(length, 1)}cqw)`,
        }}>
        {children}
      </div>
    </div>
  )
}

export function HeroChug({
  durationMs,
  className,
}: Readonly<{ durationMs: number | null; className?: string }>) {
  if (durationMs === null) return null
  return (
    <div
      className={twMerge(
        'flex items-center gap-[0.4em] text-[min(5vh,2.5rem)] leading-none text-muted-foreground',
        className
      )}>
      <Beer className='size-[0.9em] shrink-0 text-primary' />
      <span className='font-f1-bold text-[0.55em] tracking-widest uppercase'>
        {loc.no.entry.chug}
      </span>
      <span className='font-f1-italic text-foreground tabular-nums'>
        {formatTime(durationMs, true)}
      </span>
    </div>
  )
}

export function HeroTime({
  duration,
  status,
  max,
  className,
}: Readonly<{
  duration: number | null | undefined
  status: EntryStatus
  max: string
  className?: string
}>) {
  const label = timeLabel(duration, status)
  const hasTime =
    !isPending(status) && duration !== null && duration !== undefined
  return (
    <FitText
      length={Math.max(label.length, 7)}
      ratio={135}
      max={max}
      className={twMerge(
        'font-f1-italic uppercase tabular-nums',
        className,
        !hasTime && 'text-muted-foreground'
      )}>
      {status === 'in_progress' && (
        <span className='mr-[0.25em] inline-block size-[0.3em] -translate-y-[0.1em] rounded-full bg-primary align-middle motion-safe:animate-pulse' />
      )}
      {label}
    </FitText>
  )
}

function isPending(status: EntryStatus): boolean {
  return (
    status === 'planned' || status === 'in_progress' || status === 'cancelled'
  )
}

function timeLabel(
  duration: number | null | undefined,
  status: EntryStatus
): string {
  if (isPending(status)) return loc.no.common.status[status]
  if (duration !== null && duration !== undefined)
    return formatTime(duration).replace(/^0/, '')
  if (status === 'completed') return loc.no.timeEntry.dnf
  return loc.no.common.status[status]
}
