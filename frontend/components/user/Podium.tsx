import loc from '@common/locale/locales'
import { getUserFullName, type UserInfo } from '@common/models/user'
import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'
import { twMerge } from 'tailwind-merge'

export type PodiumEntry = {
  user: UserInfo
  rank: number
  detail?: ReactNode
}

type PodiumProps = {
  entries: PodiumEntry[]
} & ComponentProps<'ol'>

const MEDAL_STYLES = [
  'border-yellow-400/60 from-yellow-400/35 to-yellow-400/5 text-yellow-300',
  'border-gray-300/50 from-gray-300/30 to-gray-300/5 text-gray-200',
  'border-amber-600/60 from-amber-600/35 to-amber-600/5 text-amber-500',
]

const SLOT_STYLES = [
  'order-2',
  'order-1 mt-6 sm:mt-10',
  'order-3 mt-10 sm:mt-14',
]

function medalStyle(rank: number) {
  return (
    MEDAL_STYLES[rank - 1] ??
    'border-border from-foreground/10 to-transparent text-muted-foreground'
  )
}

function PodiumCard({
  entry,
  slot,
}: Readonly<{ entry: PodiumEntry; slot: number }>) {
  const { user, rank, detail } = entry
  const isWinner = slot === 0
  return (
    <li className={twMerge('flex min-w-0 flex-1 flex-col', SLOT_STYLES[slot])}>
      <Link
        to={`/users/${user.id}`}
        title={getUserFullName(user)}
        className={twMerge(
          'relative flex h-full min-h-24 min-w-0 flex-col items-center justify-center overflow-hidden rounded-sm border bg-linear-to-b px-1 py-3 text-center transition-colors hover:brightness-125 sm:min-h-32 sm:px-3 sm:py-4',
          medalStyle(rank)
        )}>
        <span
          aria-hidden
          className='pointer-events-none absolute top-1/2 -left-4 -translate-y-1/2 font-kh-interface text-[10rem] leading-none font-black tabular-nums opacity-20 sm:-left-5 sm:text-[12rem]'>
          {rank}
        </span>
        <span className='sr-only'>{loc.no.podium.place(rank)}</span>
        <span
          className={twMerge(
            'relative z-1 -mb-2.5 w-full font-northwell text-3xl leading-none wrap-anywhere text-primary normal-case sm:text-4xl',
            isWinner && 'text-4xl sm:text-5xl'
          )}>
          {user.firstName}
        </span>
        <span
          className={twMerge(
            'relative w-full font-f1 text-xs leading-none font-bold wrap-anywhere text-foreground uppercase sm:text-sm',
            isWinner && 'text-sm sm:text-base'
          )}>
          {user.lastName}
        </span>
        {detail && (
          <span className='relative mt-1 font-kh-interface text-sm text-muted-foreground tabular-nums'>
            {detail}
          </span>
        )}
      </Link>
    </li>
  )
}

export default function Podium({
  entries,
  className,
  ...props
}: Readonly<PodiumProps>) {
  if (entries.length === 0) return null
  return (
    <ol
      className={twMerge('flex items-stretch gap-2 sm:gap-4', className)}
      {...props}>
      {entries.slice(0, 3).map((entry, slot) => (
        <PodiumCard key={entry.user.id} entry={entry} slot={slot} />
      ))}
    </ol>
  )
}
