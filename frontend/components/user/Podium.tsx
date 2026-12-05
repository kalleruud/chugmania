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
  'border-yellow-300 from-yellow-300/80 via-yellow-600/50 to-yellow-900/40 text-yellow-100 shadow-[0_0_24px_-4px] shadow-yellow-400/60',
  'border-gray-200 from-gray-100/70 via-gray-400/40 to-gray-700/40 text-white shadow-[0_0_20px_-6px] shadow-gray-200/50',
  'border-amber-500 from-amber-400/70 via-amber-700/50 to-amber-950/40 text-amber-200 shadow-[0_0_20px_-6px] shadow-amber-500/50',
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
          'group relative flex h-full min-h-24 min-w-0 flex-col items-center justify-center overflow-hidden rounded-sm border bg-linear-to-br px-1 py-3 text-center transition-transform duration-300 ease-out hover:-translate-y-1 sm:min-h-32 sm:px-3 sm:py-4',
          medalStyle(rank)
        )}>
        <span
          aria-hidden
          className='pointer-events-none absolute top-1/2 -left-4 -translate-y-1/2 font-kh-interface text-[10rem] leading-none font-black tabular-nums opacity-25 sm:-left-5 sm:text-[12rem]'>
          {rank}
        </span>
        <span
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-linear-to-b from-white/30 via-white/5 via-40% to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-100'
        />
        <span
          aria-hidden
          className='pointer-events-none absolute inset-0 bg-white opacity-0 transition-opacity duration-300 group-hover:opacity-15'
        />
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
          <span className='relative mt-1 font-kh-interface text-sm text-foreground/80 tabular-nums'>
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
