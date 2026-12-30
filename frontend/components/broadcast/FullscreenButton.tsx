import { Button } from '@/components/ui/button'
import loc from '@common/locale/locales'
import { Maximize, Minimize } from 'lucide-react'
import { useEffect, useState } from 'react'

export default function FullscreenButton() {
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement)

  useEffect(() => {
    const update = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', update)
    return () => {
      document.removeEventListener('fullscreenchange', update)
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [])

  if (!document.fullscreenEnabled) return undefined

  const { fullscreen, exitFullscreen } = loc.no.broadcast
  const toggle = () =>
    void (isFullscreen
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen())

  return (
    <Button
      variant='ghost'
      size='icon-sm'
      aria-label={isFullscreen ? exitFullscreen : fullscreen}
      onClick={toggle}>
      {isFullscreen ? <Minimize /> : <Maximize />}
    </Button>
  )
}
