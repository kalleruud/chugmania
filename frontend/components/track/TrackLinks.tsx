import loc from '@common/locale/locales'
import { trackLinks, type Track } from '@common/models/track'
import {
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  CubeIcon,
} from '@heroicons/react/24/solid'
import type { ReactNode } from 'react'
import { Button } from '../ui/button'

function LinkButton({
  href,
  children,
}: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Button variant='outline' size='icon' asChild>
      <a href={href} target='_blank' rel='noopener noreferrer'>
        {children}
      </a>
    </Button>
  )
}

export default function TrackLinks({ track }: Readonly<{ track: Track }>) {
  const links = trackLinks(track)
  if (!links) return undefined
  const site = track.game === 'turbo' ? 'Turbo' : 'TMX'

  return (
    <>
      <LinkButton href={links.page}>
        <ArrowTopRightOnSquareIcon />
        <span className='sr-only'>{site}</span>
      </LinkButton>
      <LinkButton href={links.viewer}>
        <CubeIcon />
        <span className='sr-only'>{loc.no.tracks.links.viewer}</span>
      </LinkButton>
      <LinkButton href={links.download}>
        <ArrowDownTrayIcon />
        <span className='sr-only'>{loc.no.tracks.links.download}</span>
      </LinkButton>
    </>
  )
}
