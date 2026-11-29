import { Button } from '@/components/ui/button'
import loc from '@common/locale/locales'
import { Maximize, Minimize } from 'lucide-react'
import { useEffect, useState } from 'react'

export default function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement)

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  if (!document.fullscreenEnabled) return null

  const label = isFullscreen
    ? loc.no.entry.exitFullscreen
    : loc.no.entry.fullscreen

  return (
    <Button
      variant='ghost'
      size='icon-lg'
      aria-label={label}
      title={label}
      className='rounded-full text-muted-foreground'
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen()
      }}>
      {isFullscreen ? (
        <Minimize className='size-5' />
      ) : (
        <Maximize className='size-5' />
      )}
    </Button>
  )
}
