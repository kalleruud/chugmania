import TrackMinimapIcon from '@/components/track/TrackMinimapIcon'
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
  live: boolean
  badges?: ReactNode
  actions?: ReactNode
  onBack: () => void
  children: ReactNode
}

export default function EntryHero({
  track,
  session,
  eyebrow,
  live,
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
  const context = (
    <span className='flex min-w-0 gap-2 truncate text-[0.6875rem] tracking-[0.2em] text-muted-foreground uppercase md:text-[min(1.6vh,0.875rem)]'>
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
  )

  return (
    <section className='relative isolate flex min-h-dvh flex-col overflow-hidden bg-background'>
      {imageUrl && (
        <img
          src={imageUrl}
          alt=''
          onError={onError}
          className='absolute inset-0 -z-20 size-full scale-110 object-cover opacity-30 blur-2xl'
        />
      )}
      <div className='absolute inset-0 -z-10 bg-linear-to-b from-background/60 via-background/80 to-background' />

      <header className='sm:pt-safe-or-[4vh] flex flex-col gap-1 px-4 pt-safe-or-4 sm:px-[6vw]'>
        <div className='flex items-center gap-2 sm:gap-3'>
          <Button
            variant='ghost'
            size='icon'
            onClick={onBack}
            aria-label={loc.no.entry.back}
            className='-ml-2 rounded-full text-muted-foreground'>
            <ArrowLeft className='size-5' />
          </Button>
          <span className='font-f1-black shrink-0 text-sm tracking-wider text-primary uppercase md:text-[min(2.4vh,1.25rem)]'>
            Chugmania
          </span>
          {live && (
            <span className='font-f1-black flex shrink-0 items-center gap-1.5 rounded-sm border-2 border-primary px-2 py-0.5 text-[0.625rem] tracking-wider md:text-[min(1.6vh,0.875rem)]'>
              <span className='size-1.5 rounded-full bg-primary motion-safe:animate-pulse' />
              {loc.no.activeEntry.live}
            </span>
          )}
          <span className='hidden items-center gap-2 md:flex'>{badges}</span>
          <div className='ml-auto flex min-w-0 items-center gap-2 md:gap-[1.5vw]'>
            <span className='hidden min-w-0 md:flex'>{context}</span>
            {track ? (
              <Link
                to={`/tracks/${track.id}`}
                className='min-w-0 truncate font-kh-interface text-xl tabular-nums hover:underline md:text-[min(3.6vh,2rem)]'>
                {trackName}
              </Link>
            ) : (
              <span className='min-w-0 truncate font-kh-interface text-xl md:text-[min(3.6vh,2rem)]'>
                {trackName}
              </span>
            )}
            {track && (
              <TrackMinimapIcon
                track={track}
                className='size-8 md:size-[min(5vh,3rem)]'
              />
            )}
            <div className='-mr-2 flex shrink-0 items-center text-muted-foreground sm:gap-1'>
              {actions}
              <FullscreenButton />
            </div>
          </div>
        </div>
        <div className='flex items-center gap-2 pl-10 md:hidden'>
          {badges}
          {context}
        </div>
      </header>

      <div className='sm:pb-safe-or-[5vh] flex flex-1 flex-col gap-[4vh] px-4 pt-[3vh] pb-safe-or-6 sm:px-[6vw]'>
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
