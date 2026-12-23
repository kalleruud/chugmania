import loc from '@common/locale/locales'
import { twMerge } from 'tailwind-merge'
import {
  CARD,
  type BracketMatch,
  type BracketPageLayout,
} from './bracketLayout'
import BracketMatchCard from './BracketMatchCard'
import BracketPageConnectors from './BracketPageConnectors'

const PLACED =
  'absolute inset-x-0 top-0 transition-transform duration-500 ease-in-out motion-reduce:transition-none'

function getDestination(
  match: BracketMatch,
  matches: BracketMatch[]
): string | undefined {
  const label = (id: string | null) => {
    const next = matches.find(match => match.id === id)
    return next?.stage === 'grand_final_reset'
      ? undefined
      : next?.tournament.label
  }
  const winner = label(match.tournament.winnerTo)
  const loser = label(match.tournament.loserTo)
  if (!winner) return undefined
  if (!loser) return `→ ${winner}`
  return `${loc.no.tournament.winnerCode}→${winner} ${loc.no.tournament.loserCode}→${loser}`
}

export default function BracketPagerPage({
  page,
  matches,
  isInteractive,
  isAhead,
  isNext,
  isLast,
}: Readonly<{
  page: BracketPageLayout
  matches: BracketMatch[]
  isInteractive: boolean
  isAhead: boolean
  isNext: boolean
  isLast: boolean
}>) {
  const cards = new Map(
    page.rounds.flatMap(round =>
      round.matches.map(match => [
        match.id,
        <BracketMatchCard
          key={match.id}
          match={match}
          destination={getDestination(match, matches)}
        />,
      ])
    )
  )
  const positions = isAhead ? page.besidePrevious : page.stacked

  return (
    <div inert={!isInteractive} className='relative w-full flex-none'>
      <BracketPageConnectors connectors={page.connectors} isVisible={isNext} />
      <div
        className={twMerge(
          'absolute inset-y-0 left-2',
          isLast ? '-right-14' : 'right-5'
        )}>
        {page.rounds.map((round, index) => (
          <section key={index}>
            <h4
              style={{
                transform: `translateY(${positions.headings[index]}px)`,
              }}
              className={twMerge(PLACED, 'truncate')}>
              {round.title}
            </h4>
            {round.matches.map(match => (
              <div
                key={match.id}
                style={{
                  height: CARD.height,
                  transform: `translateY(${positions.cards.get(match.id)}px)`,
                }}
                className={PLACED}>
                {cards.get(match.id)}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
