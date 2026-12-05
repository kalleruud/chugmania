import loc from '@common/locale/locales'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

export function SeeMoreLink({
  to,
  className,
}: Readonly<{ to: string; className?: string }>) {
  return (
    <Link
      to={to}
      className={twMerge(
        'flex items-center gap-1 self-end rounded-sm px-2 py-1 text-sm text-muted-foreground transition-colors duration-300 hover:text-foreground',
        className
      )}>
      {loc.no.common.seeMore}
      <ChevronRight className='size-4' />
    </Link>
  )
}
