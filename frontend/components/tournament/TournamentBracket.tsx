import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { useData } from '@/contexts/DataContext'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import { shortName } from '@/lib/lookup-utils'
import type { Match } from '@common/models/match'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { useCallback, useState } from 'react'
import { twMerge } from 'tailwind-merge'
import { groupMatchesByTrack } from '../match/groupMatchesByTrack'
import MatchDetails from '../match/MatchDetails'
import MatchList from '../match/MatchList'
import { matchResult } from '../match/matchResult'
import { bestRowClassName } from '../row/bestRow'
import { TrackRow } from '../track/TrackRow'

function rounds(matches: Match[], side: 'upper' | 'lower') {
  const grouped = new Map<number, Match[]>()
  for (const match of matches) {
    if (match.tournament?.bracket !== side) continue
    const round = match.tournament.round
    const group = grouped.get(round) ?? []
    group.push(match)
    grouped.set(round, group)
  }
  return [...grouped.values()]
}

export default function TournamentBracket({
  matches,
  active,
  draft,
  hideTracks,
}: {
  matches: Match[]
  active?: string
  draft: boolean
  hideTracks: boolean
}) {
  const rowHeight = hideTracks ? 112 : 144
  const { users, tracks, bests } = useData()
  const open = useOpenMatchBroadcast()
  const [overflow, setOverflow] = useState(false)
  const observeWidth = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const observer = new ResizeObserver(() =>
      setOverflow(el.scrollWidth > el.clientWidth)
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const upper = rounds(matches, 'upper')
  const lower = rounds(matches, 'lower')
  const finals = matches.filter(m => m.tournament?.bracket === 'final')
  const columns = Math.max(upper.length, lower.length) + (finals.length ? 1 : 0)
  if (!columns) return null
  const roundTracks = new Map(
    [...upper, ...lower, finals].map(group => [
      group,
      hideTracks ? [] : groupMatchesByTrack(group).filter(g => g.track),
    ])
  )
  const maxTrackRows = Math.max(
    ...Array.from(roundTracks.values(), groups => groups.length)
  )
  const heading = 40 + maxTrackRows * 60
  const height =
    Math.max(finals.length ? 3 : 0, ...upper.map(group => group.length)) *
    rowHeight
  const lowerHeight =
    Math.max(0, ...lower.map(group => group.length)) * rowHeight
  const lowerOffset = height + heading + 40
  const positions = new Map<string, { x: number; y: number }>()
  function column(
    group: Match[],
    x: number,
    offset: number,
    space: number,
    repeat = false
  ) {
    const activeMatches = group.filter(m => !isInactiveFinalReset(m))
    const maps = roundTracks.get(group) ?? []
    const phase =
      group[0].stage === 'grand_final'
        ? 'Grand finale'
        : stageName(group[0].stage)
    return (
      <div
        className='absolute px-4'
        key={group[0].id}
        style={{
          left: `${(x / columns) * 100}%`,
          width: `${100 / columns}%`,
          top: offset,
        }}>
        <div className='flex justify-between font-kh-interface text-sm text-muted-foreground uppercase'>
          <span>
            {phase}
            {repeat ? ' 2' : ''}
          </span>
          <span>
            {activeMatches.filter(m => m.winner).length}/{activeMatches.length}
          </span>
        </div>
        {maps.map(({ track, matches }) => {
          const item = tracks?.find(t => t.id === track)
          if (!item) return null
          const labels = matches.map(m => m.tournament?.label).join(', ')
          return (
            <TrackRow
              key={matches[0].id}
              item={item}
              compact
              className='mt-1 rounded-sm bg-card'>
              {maps.length > 1 && (
                <span
                  className='block truncate font-kh-interface text-xs text-muted-foreground'
                  title={labels}>
                  {labels}
                </span>
              )}
            </TrackRow>
          )
        })}
        {group.map((match, index) => {
          const center = heading + space / 2
          const y =
            group === finals
              ? center + index * rowHeight
              : heading + (space * (index + 0.5)) / group.length
          positions.set(match.id, { x, y: y + offset })
          const current = match.id === active
          const result = matchResult(match, bests)
          return (
            <Button
              variant='ghost'
              type='button'
              key={match.id}
              onClick={() => open(match)}
              disabled={draft || isInactiveFinalReset(match)}
              className={twMerge(
                bestRowClassName(result.lapBest),
                'absolute inset-x-4 h-auto -translate-y-1/2 flex-col items-stretch gap-0 border bg-card p-0 text-left text-muted-foreground disabled:opacity-100',
                isInactiveFinalReset(match) && 'border-dashed',
                current && 'border-primary bg-live-card text-foreground'
              )}
              style={{ top: y }}>
              <span className='flex h-22'>
                <span className='flex w-14 shrink-0 flex-col items-center justify-center gap-2 border-r font-kh-interface text-sm'>
                  {match.tournament?.label}
                  {current && <span className='live-dot' />}
                </span>
                <span className='grid min-w-0 flex-1 grid-rows-2 divide-y'>
                  {[match.user1, match.user2].map((id, i) => {
                    const user = users?.find(u => u.id === id)
                    const slot = i
                      ? match.tournament?.slot2
                      : match.tournament?.slot1
                    const name = shortName(user, slot || '–')
                    return (
                      <span
                        key={i}
                        className={twMerge(
                          'content-center truncate px-4 font-f1 text-base font-bold uppercase',
                          id &&
                            match.winner === id &&
                            'text-foreground underline decoration-primary decoration-2 underline-offset-4'
                        )}>
                        {name}
                      </span>
                    )
                  })}
                </span>
              </span>
              {!hideTracks && (
                <MatchDetails
                  match={match}
                  result={result}
                  className='h-8 justify-end border-t px-3'
                />
              )}
            </Button>
          )
        })}
      </div>
    )
  }
  const cards = [
    ...upper.map((g, i) => column(g, i, 0, height)),
    ...lower.map((g, i) =>
      column(
        g,
        i,
        lowerOffset,
        lowerHeight,
        i > 0 && lower[i - 1][0].stage === g[0].stage
      )
    ),
  ]
  if (finals.length) cards.push(column(finals, columns - 1, 0, height))
  return (
    <>
      <div
        key={columns}
        ref={observeWidth}
        className='-mx-4 overflow-x-auto'
        tabIndex={0}
        aria-label='Sluttspill'>
        <div
          className='relative'
          style={{
            minWidth: columns * 284,
            height: lowerHeight
              ? lowerOffset + heading + lowerHeight
              : heading + height,
          }}>
          {matches.map(match => {
            const end = positions.get(match.id)
            if (!end) return null
            return match.tournament?.feeders.map(id => {
              const start = positions.get(id)
              if (
                !start ||
                start.x >= end.x ||
                (end.y > lowerOffset && start.y < lowerOffset)
              )
                return null
              const distance = end.y - start.y
              return (
                <span
                  key={id + match.id}
                  style={{
                    left: `${((start.x + 0.5) / columns) * 100}%`,
                    width: `${((end.x - start.x) / columns) * 100}%`,
                    top: Math.min(start.y, end.y),
                    height: Math.abs(distance),
                  }}
                  className={twMerge(
                    'absolute flex text-bracket-line',
                    distance < 0 && '-scale-y-100'
                  )}
                  aria-hidden>
                  <span className='flex-1 border-t border-r border-current' />
                  <span className='flex-1 border-b border-current' />
                </span>
              )
            })
          })}
          {cards}
        </div>
      </div>
      {overflow && (
        <p className='text-sm text-muted-foreground desktop:hidden'>
          Sveip sidelengs for å se hele sluttspillet.
        </p>
      )}
      <Collapsible>
        <CollapsibleTrigger
          type='button'
          className='cursor-pointer py-2 text-sm text-muted-foreground'>
          Vis sluttspillmatcher med baner og tider
        </CollapsibleTrigger>
        <CollapsibleContent>
          <MatchList matches={matches} draft={draft} hideTracks={hideTracks} />
        </CollapsibleContent>
      </Collapsible>
    </>
  )
}
