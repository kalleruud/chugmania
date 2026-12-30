import { useTrackImage } from '@/hooks/useTrackImage'
import { cn } from '@/lib/utils'
import loc from '@common/locale/locales'
import type { Track } from '@common/models/track'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import CloseButton from './CloseButton'
import FullscreenButton from './FullscreenButton'

type BroadcastShellProps = {
  track: Track | undefined
  status?: string
  problem?: string
  isRunning?: boolean
  actions?: ReactNode
  closeTo: string
  footer?: ReactNode
  children: ReactNode
}

export default function BroadcastShell({
  track,
  status,
  problem,
  isRunning,
  actions,
  closeTo,
  footer,
  children,
}: Readonly<BroadcastShellProps>) {
  const { imageUrl, onError } = useTrackImage(track)
  const label = problem ?? status

  return (
    <main className='relative isolate flex min-h-dvh flex-col overflow-clip bg-broadcast pb-safe leading-[normal] text-white'>
      {imageUrl && (
        <img
          className='absolute inset-0 -z-1 size-full scale-120 object-cover opacity-8 blur-[3vmax]'
          src={imageUrl}
          alt=''
          onError={onError}
        />
      )}
      <header
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 z-2 flex items-center justify-between portrait:items-start',
          '[--edge-x:2vw] [--edge-y:2.5vh] portrait:[--edge-x:4vw] portrait:[--edge-y:2vh]',
          'pt-[max(var(--edge-y),env(safe-area-inset-top))] pr-[max(var(--edge-x),env(safe-area-inset-right))] pl-[max(var(--edge-x),env(safe-area-inset-left))]'
        )}>
        <div
          role='img'
          aria-label='Chugmania'
          className="aspect-1422/588 w-[clamp(49px,6vw,128px)] bg-primary mask-[url('/cm.svg')] mask-contain mask-center mask-no-repeat"
        />
        <div className='pointer-events-auto flex items-center gap-4 portrait:flex-col-reverse portrait:items-end portrait:gap-1'>
          {label && (
            <span className='flex min-w-[6vw] items-center justify-end gap-2 broadcast-title text-[clamp(12px,1.1vw,24px)]'>
              {isRunning && !problem && (
                <span className='size-2 rounded-full bg-primary motion-safe:animate-pulse' />
              )}
              {label}
            </span>
          )}
          <div className='flex items-center gap-1'>
            {actions}
            <FullscreenButton />
            <CloseButton
              fallback={closeTo}
              variant='ghost'
              size='icon-sm'
              aria-label={loc.no.broadcast.close}>
              <X />
            </CloseButton>
          </div>
        </div>
      </header>
      <div className='broadcast-stage relative grid flex-1'>{children}</div>
      {footer}
    </main>
  )
}
