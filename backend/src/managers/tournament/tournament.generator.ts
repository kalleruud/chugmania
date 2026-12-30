import loc from '@common/locale/locales'
import type {
  Participant,
  Slot,
  TournamentConfig,
  TournamentFixture,
  TournamentGroup,
  TournamentState,
} from '@common/models/tournament'
import {
  bracketSize,
  tournamentProblem,
  upperStage,
} from '@common/utils/tournament'
import { createHash } from 'node:crypto'
import type { MatchStage } from '../../../database/schema'
import { seedingOrder } from './tournament'

type GenerationInput = Pick<TournamentState, 'id' | 'config'>
const MAX_EMPTY_GROUPS = 32

function groupNames(session: string, count: number): string[] {
  const names = loc.no.tournament.groupNames
    .map(name => ({
      name,
      seed: createHash('sha256').update(`${session}:${name}`).digest('hex'),
    }))
    .toSorted((a, b) => a.seed.localeCompare(b.seed))
    .map(row => row.name)
  return Array.from({ length: count }, (_, index) => {
    const name = names[index % names.length]
    const cycle = Math.floor(index / names.length)
    return cycle ? `${name} ${cycle + 1}` : name
  })
}

function snakeGroup(seed: number, groups: number): number {
  const position = seed % groups
  return Math.floor(seed / groups) % 2 === 0 ? position : groups - 1 - position
}

function schedulePairs(players: string[]): [string, string][] {
  const pending: [string, string][] = []
  players.forEach((player, index) =>
    players.slice(index + 1).forEach(other => pending.push([player, other]))
  )
  const result: [string, string][] = []
  const last = new Map<string, number>()
  while (pending.length) {
    const spacing = (pair: [string, string]) =>
      pair
        .map(user => result.length - (last.get(user) ?? -Infinity))
        .sort((a, b) => a - b)
    let best = 0
    for (let i = 1; i < pending.length; i++) {
      const a = spacing(pending[i])
      const b = spacing(pending[best])
      if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) best = i
    }
    const [pair] = pending.splice(best, 1)
    pair.forEach(user => last.set(user, result.length))
    result.push(pair)
  }
  return result
}

type AddFixture = (
  stage: MatchStage,
  bracket: TournamentFixture['bracket'],
  round: number,
  slot1: Slot,
  slot2: Slot,
  groupId?: string | null
) => TournamentFixture

function createFixture(
  input: GenerationInput,
  index: number,
  stage: MatchStage,
  bracket: TournamentFixture['bracket'],
  round: number,
  slot1: Slot,
  slot2: Slot,
  groupId: string | null = null
): TournamentFixture {
  const id = `${input.id}:fixture-${index}`
  return {
    id,
    groupId,
    bracket,
    round,
    order: index,
    slot1,
    slot2,
    match: {
      webhookCapture: null,
      user1DurationMs: null,
      user2DurationMs: null,
      user1ChugDurationMs: null,
      user2ChugDurationMs: null,
      id,
      user1: slot1.kind === 'player' ? slot1.user : null,
      user2: slot2.kind === 'player' ? slot2.user : null,
      winner: null,
      duration: null,
      comment: null,
      stage,
      status: 'planned',
      session: input.config.session,
      track: null,
      createdAt: new Date(0),
      updatedAt: null,
      deletedAt: null,
    },
  }
}

function createGroupFixtures(
  participants: Participant[],
  groups: TournamentGroup[],
  add: AddFixture
): void {
  const queues = groups.map(group =>
    schedulePairs(
      participants.filter(p => p.groupId === group.id).map(p => p.user)
    )
  )
  for (let index = 0; queues.some(queue => queue.length > index); index++) {
    groups.forEach((group, groupIndex) => {
      const pair = queues[groupIndex].at(index)
      if (pair)
        add(
          'group',
          'group',
          0,
          { kind: 'player', user: pair[0] },
          { kind: 'player', user: pair[1] },
          group.id
        )
    })
  }
}

function bracketOrder(count: number): number[] {
  let order = [0]
  while (order.length < count) {
    const lowest = order.length * 2 - 1
    order = order.flatMap(seed => [seed, lowest - seed])
  }
  return order
}

/**
 * Orders the opening matches, where match `i` pairs seed `i` with its mirrored
 * seed. The bracket is split into one section per advancing rank, and each
 * section gets one player from every group, so group rivals meet as late as
 * possible while the top two seeds stay in opposite halves.
 */
function openingMatchOrder(groups: number, advancementCount: number): number[] {
  if (groups === 1 || advancementCount === 1)
    return bracketOrder((groups * advancementCount) / 2)
  return bracketOrder(advancementCount).flatMap(section =>
    bracketOrder(groups / 2).map(
      position =>
        Math.floor(section / 2) * groups + position * 2 + (section % 2)
    )
  )
}

function createUpperBracket(
  config: TournamentConfig,
  groups: TournamentGroup[],
  participants: Participant[],
  add: AddFixture
): TournamentFixture[][] {
  const size = bracketSize(config, participants.length)
  const seeds: Slot[] = []
  if (groups.length) {
    for (let rank = 1; rank <= config.advancementCount; rank++)
      for (const group of groups)
        seeds.push({ kind: 'group_rank', groupId: group.id, rank })
  } else {
    for (const { user } of participants) seeds.push({ kind: 'player', user })
  }
  const order = groups.length
    ? openingMatchOrder(groups.length, config.advancementCount)
    : bracketOrder(size / 2)
  let slots = order.flatMap(i => [seeds[i], seeds.at(size - i - 1)])
  const rounds: TournamentFixture[][] = []
  while (slots.length > 1) {
    const round: TournamentFixture[] = []
    const next: Slot[] = []
    for (let i = 0; i < slots.length; i += 2) {
      const first = slots[i]
      const second = slots[i + 1]
      if (!first) throw new Error(loc.no.tournament.invalid)
      if (!second) {
        next.push(first)
        continue
      }
      const fixture = add(
        upperStage(slots.length),
        'upper',
        rounds.length + 1,
        first,
        second
      )
      round.push(fixture)
      next.push(winner(fixture))
    }
    rounds.push(round)
    slots = next
  }
  return rounds
}

function winner(fixture: TournamentFixture): Slot {
  return { kind: 'match_winner', matchId: fixture.id }
}

function loser(fixture: TournamentFixture): Slot {
  return { kind: 'match_loser', matchId: fixture.id }
}

function createDoubleEliminationBracket(
  upperRounds: TournamentFixture[][],
  fixtures: TournamentFixture[],
  add: AddFixture
): TournamentFixture[] {
  const entrantCount = upperRounds[0].length * 2
  const upperFinal = upperRounds[upperRounds.length - 1][0]
  const first = upperRounds[0]
  const groupFixtures = fixtures.filter(f => f.bracket === 'group')
  const firstLowerStage = entrantCount === 8 ? 'loser_quarter' : 'loser_semi'
  const lower = []
  for (let i = 0; i < first.length; i += 2)
    lower.push(
      add(firstLowerStage, 'lower', 1, loser(first[i]), loser(first[i + 1]))
    )
  const ordered = [...groupFixtures, ...first, ...lower]
  let lastLower = lower[0]
  if (entrantCount === 8) {
    const semis = upperRounds[1]
    const drops = [
      add('loser_semi', 'lower', 2, winner(lower[0]), loser(semis[1])),
      add('loser_semi', 'lower', 2, winner(lower[1]), loser(semis[0])),
    ]
    lastLower = add(
      'loser_semi',
      'lower',
      3,
      winner(drops[0]),
      winner(drops[1])
    )
    ordered.push(...semis, ...drops, lastLower)
  }
  const lowerFinal = add(
    'loser_final',
    'lower',
    entrantCount === 8 ? 4 : 2,
    winner(lastLower),
    loser(upperFinal)
  )
  const grandFinal = add(
    'grand_final',
    'final',
    1,
    winner(upperFinal),
    winner(lowerFinal)
  )
  const reset = add(
    'grand_final_reset',
    'final',
    2,
    winner(grandFinal),
    loser(grandFinal)
  )
  ordered.push(upperFinal, lowerFinal, grandFinal, reset)
  return ordered
}

function assignStageTracks(
  fixtures: TournamentFixture[],
  stageTracks: TournamentConfig['stageTracks']
): void {
  const stageCounts = new Map<string, number>()
  const stageTotals = new Map<string, number>()
  fixtures.forEach(fixture => {
    const stage = fixture.match.stage ?? ''
    stageTotals.set(stage, (stageTotals.get(stage) ?? 0) + 1)
  })
  fixtures.forEach((fixture, index) => {
    fixture.order = index
    const stage = fixture.match.stage ?? ''
    const tracks = stage ? (stageTracks[stage] ?? []) : []
    const count = stageCounts.get(stage) ?? 0
    const total = stageTotals.get(stage) ?? 0
    fixture.match.track =
      tracks[Math.floor((count * tracks.length) / total)] ?? null
    stageCounts.set(stage, count + 1)
  })
}

function generateTournamentGroups(
  input: GenerationInput,
  inputs: Participant[]
): Pick<TournamentState, 'groups' | 'participants'> {
  const config = input.config
  const groups = groupNames(
    config.session,
    Math.min(config.groupsCount, Math.max(inputs.length, MAX_EMPTY_GROUPS))
  ).map((name, position) => ({
    id: `${input.id}:group-${position}`,
    name,
    position,
  }))
  const participants = inputs.toSorted(seedingOrder).map((player, index) => ({
    ...player,
    admission: index,
    groupId: groups.length ? groups[snakeGroup(index, groups.length)].id : null,
  }))
  return { groups, participants }
}

function generateFixtures(
  input: GenerationInput,
  groups: TournamentGroup[],
  participants: Participant[]
): TournamentFixture[] {
  const config = input.config
  let fixtures: TournamentFixture[] = []
  const add: AddFixture = (stage, bracket, round, slot1, slot2, groupId) => {
    const fixture = createFixture(
      input,
      fixtures.length,
      stage,
      bracket,
      round,
      slot1,
      slot2,
      groupId
    )
    fixtures.push(fixture)
    return fixture
  }
  createGroupFixtures(participants, groups, add)
  if (config.advancementCount) {
    const upperRounds = createUpperBracket(config, groups, participants, add)
    if (config.eliminationType === 'double')
      fixtures = createDoubleEliminationBracket(upperRounds, fixtures, add)
  }
  assignStageTracks(fixtures, config.stageTracks)
  return fixtures
}

export function generateTournament(
  id: string,
  config: TournamentConfig,
  inputs: Participant[]
): TournamentState {
  const input = { id, config }
  const { groups, participants } = generateTournamentGroups(input, inputs)
  const notReadyReason = tournamentProblem(config, participants.length)
  const fixtures = notReadyReason
    ? []
    : generateFixtures(input, groups, participants)
  return {
    id,
    config,
    participants,
    groups,
    fixtures,
    tieBreakers: [],
    frozenAt: null,
    notReadyReason,
    cancelled: false,
  }
}
