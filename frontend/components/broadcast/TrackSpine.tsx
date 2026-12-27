import TrackMinimap from '@/components/track/TrackMinimap'
import loc from '@common/locale/locales'
import type { Track } from '@common/models/track'
import type { ReactNode } from 'react'

type TrackSpineProps = {
  track: Track | undefined
  children?: ReactNode
}

export default function TrackSpine({
  track,
  children,
}: Readonly<TrackSpineProps>) {
  const title = track ? track.nickname : loc.no.broadcast.unknownTrack

  return (
    <div className='flex flex-col items-center portrait:col-span-2 portrait:row-start-2 portrait:pt-[3vh]'>
      <div className='h-[15vh] w-[3.5vw] broadcast-flag portrait:absolute portrait:top-0 portrait:h-[13vh] wide:h-[11vh]' />
      <div className='flex w-full flex-1 flex-col items-center justify-center text-center wrap-anywhere portrait:justify-start'>
        {track && (
          <TrackMinimap
            track={track}
            className='max-h-[21vh] portrait:max-h-[34vh] portrait:w-[80vw] wide:max-h-[18vh]'
          />
        )}
        {title && (
          <strong className='broadcast-title text-[min(1.5vw,2.8vh)] leading-[1.15] portrait:text-[6vw]'>
            {title}
          </strong>
        )}
        {track && (
          <p className='font-kh-interface text-[min(1.9vw,3.4vh)] leading-[1.3] tracking-tight portrait:text-[6vw]'>
            <span className='text-primary'>#</span>
            {track.name}
          </p>
        )}
        <div className='flex flex-col items-center portrait:order-first'>
          {children}
        </div>
      </div>
    </div>
  )
}
