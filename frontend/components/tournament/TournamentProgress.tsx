import { Card, CardContent, CardHeader } from '@/components/ui/card'
import type { TournamentDetails } from '@common/models/tournament'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import SegmentedProgress from '../SegmentedProgress'
import TournamentPace from './TournamentPace'

export default function TournamentProgress({
  details,
  live = false,
}: {
  details: TournamentDetails
  live?: boolean
}) {
  const { total, decided } = details.progress
  const groups = new Map<string, TournamentDetails['matches']>()
  for (const match of details.matches) {
    if (isInactiveFinalReset(match)) continue
    const stage = match.stage?.replace('loser_', '').replace('_reset', '') ?? ''
    const group = groups.get(stage) ?? []
    group.push(match)
    groups.set(stage, group)
  }
  const labels: Record<string, string> = {
    group: 'Gruppespill',
    quarter: 'Kvart',
    semi: 'Semi',
    final: 'Finale',
    grand_final: 'Grand',
  }
  const segments = Array.from(groups, ([stage, matches]) => ({
    label: labels[stage] ?? stageName(matches[0].stage),
    total: matches.length,
    value: matches.filter(match => match.winner).length,
    colorClassName: 'bg-primary',
  }))
  if (!total) return null
  const bar = (
    <div className='overflow-x-auto'>
      <SegmentedProgress segments={segments} />
    </div>
  )
  if (!live) return bar
  return (
    <Card className='panel grid grid-cols-1 gap-4 p-4'>
      <CardHeader className='flex flex-row justify-between px-0 text-sm text-muted-foreground'>
        <h4 className='font-f1 uppercase'>Fremdrift</h4>
        <span>
          {decided} av {total} matcher{' '}
          <strong className='metric text-base text-foreground'>
            {Math.round((100 * decided) / total)}%
          </strong>
        </span>
      </CardHeader>
      <CardContent className='px-0'>{bar}</CardContent>
      <TournamentPace
        session={details.config.session}
        remaining={total - decided}
      />
    </Card>
  )
}
