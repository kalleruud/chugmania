import type { Game, Track } from '@common/models/track'
import { useState } from 'react'
import { twMerge } from 'tailwind-merge'
import TrackBadge from './TrackBadge'

const turboLogos: Partial<Record<string, string>> = {
  Canyon: 'canyon',
  Valley: 'valley',
  Lagoon: 'lagoon',
  Stadium: 'stadium',
}

const nextLogos: Partial<Record<string, number>> = {
  stadium: 1,
  redisland: 2,
  greencoast: 3,
  bluebay: 4,
  whiteshore: 5,
}

function logoUrl(game: Game, environment: string): string | undefined {
  if (game === 'turbo') {
    const file = turboLogos[environment]
    return file && `/environments/${file}.png`
  }
  const index = nextLogos[environment.toLowerCase().replaceAll(/\s/g, '')]
  if (index === undefined) return undefined
  return `https://trackmania.exchange/img/env/tm3_e${index}.png`
}

type EnvironmentLogoProps = {
  track: Pick<Track, 'game' | 'environment'>
  className?: string
}

export default function EnvironmentLogo({
  track,
  className,
}: Readonly<EnvironmentLogoProps>) {
  const [failed, setFailed] = useState(false)
  const { environment } = track
  if (!environment) return null

  const url = logoUrl(track.game, environment)
  if (!url || failed)
    return <TrackBadge variant='outline' environment={environment} />

  if (track.game === 'next') {
    return (
      <img
        src={url}
        alt={environment}
        title={environment}
        onError={() => setFailed(true)}
        className={twMerge(
          'size-10 shrink-0 object-contain drop-shadow-[0_1px_2px_rgb(0_0_0/0.85)]',
          className
        )}
      />
    )
  }

  return (
    <span
      className={twMerge(
        'inline-flex size-10 shrink-0 drop-shadow-[0_1px_2px_rgb(0_0_0/0.85)]',
        className
      )}>
      <span
        role='img'
        aria-label={environment}
        title={environment}
        className='size-full bg-[#ff0] mask-contain mask-center mask-no-repeat'
        style={{ maskImage: `url(${url})` }}
      />
    </span>
  )
}
