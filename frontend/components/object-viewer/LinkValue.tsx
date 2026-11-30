import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import CopyValueButton from './CopyValueButton'

export default function LinkValue({
  value,
  href,
}: Readonly<{ value: string; href: string }>) {
  return (
    <div className='flex min-w-0 items-center gap-2'>
      <Link
        to={href}
        className='group/link inline-flex min-w-0 items-center gap-1 rounded-sm font-code text-xs text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50'>
        <span className='min-w-0 truncate'>{value}</span>
        <ArrowUpRight className='size-3.5 shrink-0 transition-transform group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5' />
      </Link>
      <CopyValueButton value={value} />
    </div>
  )
}
