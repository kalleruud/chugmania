import loc from '@common/locale/locales'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'
import { Button } from './ui/button'

export function SeeMoreLink({
  to,
  className,
}: Readonly<{ to: string; className?: string }>) {
  return (
    <Button
      variant='ghost'
      size='sm'
      className={twMerge('-mr-2 w-fit text-muted-foreground', className)}
      asChild>
      <Link to={to}>
        {loc.no.common.seeMore}
        <ArrowRight />
      </Link>
    </Button>
  )
}
