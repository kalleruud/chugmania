import { useMediaQuery } from '@/hooks/useMediaQuery'
import { lazy, Suspense } from 'react'
import { Spinner } from '../../ui/spinner'
import type { BracketMatch } from './bracketLayout'
import BracketPager from './BracketPager'

const BracketCanvas = lazy(() => import('./BracketCanvas'))

export default function TournamentBracket(
  props: Readonly<{ matches: BracketMatch[]; fullscreen?: boolean }>
) {
  const isWide = useMediaQuery('(min-width: 48rem)')
  if (!isWide) return <BracketPager {...props} />
  return (
    <Suspense fallback={<Spinner />}>
      <BracketCanvas {...props} />
    </Suspense>
  )
}
