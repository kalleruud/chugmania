import loc from '@common/locale/locales'
import type { TournamentDetails } from '@common/models/tournament'
import { Maximize2 } from 'lucide-react'
import { Link } from 'react-router'
import SegmentedProgress from '../SegmentedProgress'
import { Button } from '../ui/button'
import { getBracketMatches } from './bracket/bracketLayout'
import TournamentBracket from './bracket/TournamentBracket'

export default function TournamentBracketPanel({
  details,
}: Readonly<{ details: TournamentDetails }>) {
  const matches = getBracketMatches(details.matches)
  if (!matches.length) return null

  return (
    <section className='flex min-w-0 flex-col gap-4'>
      <header className='flex items-center justify-between gap-2'>
        <h3>{loc.no.tournament.playoffs}</h3>
        <Button asChild variant='ghost' size='icon'>
          <Link
            to={`/sessions/${details.config.session}/tournament/bracket`}
            aria-label={loc.no.tournament.openBracket}
            title={loc.no.tournament.openBracket}>
            <Maximize2 />
          </Link>
        </Button>
      </header>
      <SegmentedProgress
        segments={[
          {
            label: loc.no.tournament.bracketMatches,
            value: details.progress.decided - details.progress.groupDecided,
            total: details.progress.total - details.progress.groupTotal,
            colorClassName: 'bg-chart-5',
          },
        ]}
      />
      <TournamentBracket matches={matches} />
    </section>
  )
}
