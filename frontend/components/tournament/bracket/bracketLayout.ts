import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { firstPendingMatch, stageName } from '@common/utils/tournament'

export const CARD = { width: 188, height: 84 }
export const COLUMN_GAP = 36
const ROW_GAP = 16
const LANE_GAP = 32
const LANE_TITLE_HEIGHT = 32
const HEADING_HEIGHT = 28
export const HEADING = { width: CARD.width, height: HEADING_HEIGHT }
const PAGE_HEADING_HEIGHT = 36
const PAGE_ROW_GAP = 8
const PAGE_SECTION_GAP = 24

export type BracketMatch = Match & {
  tournament: NonNullable<Match['tournament']>
}
type Point = { x: number; y: number }
type BracketHeading = Point & { id: string; text: string; isLane: boolean }

export type BracketLayout = {
  width: number
  height: number
  cards: (Point & { match: BracketMatch })[]
  headings: BracketHeading[]
  edges: { id: string; source: BracketMatch; target: BracketMatch }[]
}

export function getBracketMatches(matches: Match[]): BracketMatch[] {
  return matches.filter(
    (match): match is BracketMatch =>
      !!match.tournament && match.tournament.bracket !== 'group'
  )
}

function groupByRound(matches: BracketMatch[]): BracketMatch[][] {
  const rounds = new Map<number, BracketMatch[]>()
  for (const match of matches) {
    const round = rounds.get(match.tournament.round) ?? []
    round.push(match)
    rounds.set(match.tournament.round, round)
  }
  return [...rounds].toSorted(([a], [b]) => a - b).map(([, round]) => round)
}

export function getCurrentBracketMatch(
  matches: BracketMatch[],
  isNow: (match: BracketMatch) => boolean
): BracketMatch | undefined {
  const nextId = firstPendingMatch(matches)?.id
  return matches.find(isNow) ?? matches.find(match => match.id === nextId)
}

function roundNames(rounds: BracketMatch[][]): string[] {
  const names = rounds.map(round =>
    [...new Set(round.map(match => stageName(match.stage)))].join(' / ')
  )
  return names.map((name, index) => {
    const isRepeated = names.filter(other => other === name).length > 1
    if (!isRepeated) return name
    const number = names.slice(0, index + 1).filter(n => n === name).length
    return `${name} ${number}`
  })
}

function getRounds(
  matches: BracketMatch[],
  bracket: BracketMatch['tournament']['bracket']
): BracketMatch[][] {
  return groupByRound(
    matches.filter(match => match.tournament.bracket === bracket)
  )
}

function averageFeederY(
  match: BracketMatch,
  matches: BracketMatch[],
  getY: (id: string) => number | undefined
): number | undefined {
  const feeders = matches.flatMap(({ id, tournament }) => {
    const y = tournament.winnerTo === match.id ? getY(id) : undefined
    return y === undefined ? [] : [y]
  })
  if (!feeders.length) return undefined
  return feeders.reduce((sum, y) => sum + y, 0) / feeders.length
}

type BracketPage = { title: string; matches: BracketMatch[] }[]
type PagePositions = {
  headings: number[]
  cards: Map<string, number>
  height: number
}
export type BracketPageLayout = {
  rounds: BracketPage
  stacked: PagePositions
  besidePrevious: PagePositions
  connectors: { id: string; fromY: number; toY: number }[]
}

function pageBracket(matches: BracketMatch[]): BracketPage[] {
  const [upper, lower, finals] = [
    getRounds(matches, 'upper'),
    getRounds(matches, 'lower'),
    getRounds(matches, 'final'),
  ].map(rounds => {
    const names = roundNames(rounds)
    return rounds.map((round, index) => ({
      title: names[index],
      matches: round,
    }))
  })
  const pages = Array.from(
    { length: Math.max(upper.length, lower.length) },
    (_, index) => [
      ...upper.slice(index, index + 1),
      ...lower.slice(index, index + 1),
    ]
  )
  return finals.length ? [...pages, finals] : pages
}

function placePage(
  page: BracketPage,
  previous: BracketMatch[],
  previousCards: Map<string, number>
): PagePositions {
  const cards = new Map<string, number>()
  let bottom = -PAGE_SECTION_GAP
  const headings = page.map(round => {
    let nextY = bottom + PAGE_SECTION_GAP + PAGE_HEADING_HEIGHT
    const [firstY] = round.matches.map(match => {
      const feederY = averageFeederY(match, previous, id =>
        previousCards.get(id)
      )
      const y = Math.max(feederY ?? nextY, nextY)
      cards.set(match.id, y)
      bottom = y + CARD.height
      nextY = bottom + PAGE_ROW_GAP
      return y
    })
    return firstY - PAGE_HEADING_HEIGHT
  })
  return { headings, cards, height: bottom }
}

export function layoutPages(matches: BracketMatch[]): BracketPageLayout[] {
  const pages = pageBracket(matches)
  const stacks = pages.map(page => placePage(page, [], new Map()))
  return pages.map((rounds, index) => {
    const previousCards = stacks[index - 1]?.cards ?? new Map<string, number>()
    const besidePrevious = placePage(rounds, matches, previousCards)
    return {
      rounds,
      stacked: stacks[index],
      besidePrevious,
      connectors: matches.flatMap(({ id, tournament }) => {
        const fromY = previousCards.get(id)
        const toY = besidePrevious.cards.get(tournament.winnerTo ?? '')
        if (fromY === undefined || toY === undefined) return []
        const middle = CARD.height / 2
        return [{ id, fromY: fromY + middle, toY: toY + middle }]
      }),
    }
  })
}

export function layoutBracket(matches: BracketMatch[]): BracketLayout {
  const lanes = [
    {
      title: loc.no.tournament.upperBracket,
      rounds: getRounds(matches, 'upper'),
    },
    {
      title: loc.no.tournament.lowerBracket,
      rounds: getRounds(matches, 'lower'),
    },
  ]
  const finals = getRounds(matches, 'final')
  const hasLowerBracket = lanes[1].rounds.length > 0
  const positions = new Map<string, Point>()
  const headings: BracketHeading[] = []
  const columnX = (column: number) => column * (CARD.width + COLUMN_GAP)
  const placeRound = (round: BracketMatch[], x: number, top: number) => {
    let nextY = top
    return round.map(match => {
      const feederY = averageFeederY(match, matches, id => positions.get(id)?.y)
      const y = Math.max(feederY ?? nextY, nextY)
      nextY = y + CARD.height + ROW_GAP
      positions.set(match.id, { x, y })
      return y
    })
  }
  const getHeight = () =>
    Math.max(0, ...[...positions.values()].map(({ y }) => y + CARD.height))

  for (const { title, rounds } of lanes) {
    if (!rounds.length) continue
    let top = positions.size ? getHeight() + LANE_GAP : 0
    if (hasLowerBracket) {
      headings.push({ id: title, text: title, isLane: true, x: 0, y: top })
      top += LANE_TITLE_HEIGHT
    }
    const names = roundNames(rounds)
    rounds.forEach((round, column) => {
      const x = columnX(column)
      headings.push({
        id: `${title}-${column}`,
        text: names[column],
        isLane: false,
        x,
        y: top,
      })
      placeRound(round, x, top + HEADING_HEIGHT)
    })
  }

  const firstFinalColumn = Math.max(...lanes.map(lane => lane.rounds.length))
  const finalNames = roundNames(finals)
  finals.forEach((round, index) => {
    const x = columnX(firstFinalColumn + index)
    const [firstY] = placeRound(round, x, HEADING_HEIGHT)
    headings.push({
      id: `final-${index}`,
      text: finalNames[index],
      isLane: false,
      x,
      y: firstY - HEADING_HEIGHT,
    })
  })

  const matchesById = new Map(matches.map(match => [match.id, match]))
  const columns = firstFinalColumn + finals.length
  return {
    width: columnX(columns) - COLUMN_GAP,
    height: getHeight(),
    headings,
    cards: matches.flatMap(match => {
      const position = positions.get(match.id)
      return position ? [{ match, ...position }] : []
    }),
    edges: matches.flatMap(source => {
      const target = matchesById.get(source.tournament.winnerTo ?? '')
      return target ? [{ id: source.id, source, target }] : []
    }),
  }
}
