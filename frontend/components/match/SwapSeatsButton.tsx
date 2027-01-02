import loc from '@common/locale/locales'
import { ArrowLeftRight } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '../ui/button'

export default function SwapSeatsButton(
  props: Readonly<ComponentProps<'button'>>
) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      title={loc.no.match.swapSeats}
      aria-label={loc.no.match.swapSeats}
      {...props}>
      <ArrowLeftRight data-icon='inline-start' />
    </Button>
  )
}
