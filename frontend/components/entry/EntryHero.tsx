import { Button } from '@/components/ui/button'
import { useTrackImage } from '@/hooks/useTrackImage'
import loc from '@common/locale/locales'
import { getTrackName, type Track } from '@common/models/track'
import { ArrowLeft } from 'lucide-react'
import { type ReactNode } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import FullscreenButton from './FullscreenButton'

type EntryHeroProps = {
  track: Track | null | undefined
  session?: { id: string; name: string }
  eyebrow?: ReactNode
  badges?: ReactNode
  actions?: ReactNode
  onBack: () => void
  children: ReactNode
}

export default function EntryHero({
  track,
  session,
  eyebrow,
  badges,
  actions,
  onBack,
  children,
}: Readonly<EntryHeroProps>) {
  const { imageUrl, onError } = useTrackImage(track)
  const trackName = (
    <>
      <span className='text-primary'>#</span>
      {track ? getTrackName(track) : '000'}
    </>
  )

  return (
    <section className='relative isolate flex min-h-dvh flex-col overflow-hidden bg-background'>
      {imageUrl && (
        <img
          src={imageUrl}
          alt=''
          onError={onError}
          className='absolute inset-0 -z-20 size-full scale-110 object-cover opacity-45 blur-xl'
        />
      )}
      <div className='absolute inset-0 -z-10 bg-linear-to-b from-background/55 via-background/75 to-background' />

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
          {track ? (
            <Link
              to={`/tracks/${track.id}`}
              className='truncate font-kh-interface text-lg tracking-tight tabular-nums hover:underline sm:text-2xl'>
              {trackName}
            </Link>
          ) : (
            <span className='truncate font-kh-interface text-lg tracking-tight sm:text-2xl'>
              {trackName}
            </span>
          )}
          <span className='flex min-w-0 gap-2 truncate text-xs tracking-widest text-muted-foreground uppercase sm:text-sm'>
            {eyebrow && <span className='shrink-0'>{eyebrow}</span>}
            {eyebrow && session && <span aria-hidden>·</span>}
            {session && (
              <Link
                to={`/sessions/${session.id}`}
                className='truncate hover:text-foreground'>
                {session.name}
              </Link>
            )}
          </span>
        </div>
        <div className='flex items-center gap-2'>{badges}</div>
        {actions}
        <FullscreenButton />
      </header>

      <div className='flex flex-1 flex-col gap-[4vh] px-4 pt-[4vh] pb-safe-or-8 sm:px-[6vw]'>
        {children}
      </div>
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
