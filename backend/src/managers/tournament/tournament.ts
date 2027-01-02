import loc from '@common/locale/locales'
import type { EditMatchRequest, Match } from '@common/models/match'
import type {
  Participant,
  Slot,
  Standing,
  TournamentDetails,
  TournamentFixture,
  TournamentGroup,
  TournamentState,
} from '@common/models/tournament'
import { bracketSize, isInactiveFinalReset } from '@common/utils/tournament'
import { hasResult, rankLapTie, stageComplete } from './tournament.tie-breakers'

type RankedStanding = Pick<
  Standing,
  'user' | 'rank' | 'resolved' | 'explanation'
>

const STANDING_PRIORITY = {
  CHAMPION: 10000,
  RUNNER_UP: 9999,
  ELIMINATED: 100,
  QUALIFIED: 99,
  GROUP_ONLY: 0,
}

export function seedingOrder(a: Participant, b: Participant): number {
  return b.rating - a.rating || a.user.localeCompare(b.user)
}

function headToHead(matches: Match[], a: string, b: string): string | null {
  const match = matches.findLast(
    match =>
      decided(match) &&
      ((match.user1 === a && match.user2 === b) ||
        (match.user1 === b && match.user2 === a))
  )
  return match?.winner ?? null
}

function rankTiedPlayers(
  users: string[],
  matches: Match[],
  lapTie?: (
    users: string[],
    offset: number
  ) => { user: string; rank: number; resolved: boolean }[]
): RankedStanding[] {
  const remaining = [...users]
  const rows: RankedStanding[] = []
  while (remaining.length) {
    const winner = remaining.find(user =>
      remaining.every(
        other => user === other || headToHead(matches, user, other) === user
      )
    )
    if (!winner) {
      const tied = lapTie
        ? lapTie(remaining, rows.length)
        : remaining.map(user => ({ user, rank: 1, resolved: false }))
      return [
        ...rows,
        ...tied.map<RankedStanding>(row => ({
          ...row,
          rank: rows.length + row.rank,
          explanation: row.resolved ? 'tie_breaker' : null,
        })),
      ]
    }
    rows.push({
      user: winner,
      rank: rows.length + 1,
      resolved: true,
      explanation: remaining.length > 1 ? 'head_to_head' : null,
    })
    remaining.splice(remaining.indexOf(winner), 1)
  }
  return rows
}

function decided(match: Match): boolean {
  return hasResult(match) && match.user1 !== match.user2
}

function progress(fixtures: TournamentFixture[]): {
  decided: number
  total: number
} {
  return {
    decided: fixtures.filter(fixture => decided(fixture.match)).length,
    total: fixtures.length,
  }
}

function groupStandings(
  state: TournamentState,
  groupId: string,
  applyLaps = true
): Standing[] {
  const players = state.participants
    .filter(p => p.groupId === groupId)
    .toSorted(seedingOrder)
  const results = state.fixtures.filter(
    f =>
      f.bracket === 'group' &&
      f.groupId === groupId &&
      decided(f.match) &&
      players.some(p => p.user === f.match.user1) &&
      players.some(p => p.user === f.match.user2)
  )
  const rows = players
    .map(p => ({
      user: p.user,
      wins: results.filter(f => f.match.winner === p.user).length,
      losses: results.filter(
        f =>
          (f.match.user1 === p.user || f.match.user2 === p.user) &&
          f.match.winner !== p.user
      ).length,
    }))
    .sort((a, b) => winRatio(b) - winRatio(a))
  const standings: Standing[] = []
  for (let start = 0; start < rows.length;) {
    const tied = rows.filter(row => winRatio(row) === winRatio(rows[start]))
    for (const place of rankTiedPlayers(
      tied.map(row => row.user),
      results.map(f => f.match),
      applyLaps && groupComplete(state)
        ? (users, offset) =>
            rankLapTie(
              state,
              users,
              start + offset + 1 <= state.config.advancementCount
            )
        : undefined
    )) {
      const row = tied.find(row => row.user === place.user)
      if (row)
        standings.push({
          ...row,
          ...place,
          matchesPlayed: row.wins + row.losses,
          winPercentage: winRatio(row) * 100,
          rank: start + place.rank,
          qualifies:
            place.resolved &&
            start + place.rank <= state.config.advancementCount,
        })
    }
    start += tied.length
  }
  return standings
}

function groupComplete(state: TournamentState): boolean {
  return state.fixtures
    .filter(f => f.bracket === 'group')
    .every(f => decided(f.match))
}

function winRatio(row: Pick<Standing, 'wins' | 'losses'>): number {
  return row.wins / (row.wins + row.losses || 1)
}

export function resolveTournament(state: TournamentState): TournamentState {
  const result = structuredClone(state)
  const standings = new Map(
    result.groups.map(group => [group.id, groupStandings(result, group.id)])
  )
  const groupsDone = groupComplete(result)
  const resolve = (slot: Slot): string | null => {
    if (slot.override) return slot.override
    if (slot.kind === 'player') return slot.user
    if (slot.kind === 'group_rank')
      return groupsDone
        ? (standings
            .get(slot.groupId)
            ?.find(row => row.rank === slot.rank && row.resolved)?.user ?? null)
        : null
    const match = result.fixtures.find(f => f.id === slot.matchId)?.match
    if (!match || !decided(match)) return null
    if (slot.kind === 'match_winner') return match.winner
    return match.winner === match.user1 ? match.user2 : match.user1
  }
  const grandFinal = result.fixtures.find(f => f.match.stage === 'grand_final')
  for (let pass = 0; pass <= result.fixtures.length; pass++) {
    let changed = false
    for (const fixture of result.fixtures) {
      const inactive =
        fixture.match.stage === 'grand_final_reset' &&
        (!grandFinal ||
          !decided(grandFinal.match) ||
          grandFinal.match.winner !== lowerBracketPlayer(result, grandFinal))
      if (inactive) {
        const status =
          grandFinal && decided(grandFinal.match) ? 'cancelled' : 'planned'
        if (fixture.match.status !== status || fixture.match.winner)
          changed = true
        fixture.match.status = status
        fixture.match.winner = null
      } else if (
        isInactiveFinalReset(fixture.match) &&
        fixture.match.status === 'cancelled'
      ) {
        fixture.match.status = 'planned'
        changed = true
      }
      const user1 = inactive ? null : resolve(fixture.slot1)
      const user2 = inactive ? null : resolve(fixture.slot2)
      if (fixture.match.user1 !== user1 || fixture.match.user2 !== user2)
        changed = true
      fixture.match.user1 = user1
      fixture.match.user2 = user2
    }
    if (!changed) return result
  }
  throw new Error(loc.no.tournament.invalid)
}

function lowerBracketPlayer(
  state: TournamentState,
  fixture: TournamentFixture
): string | null {
  const slot = fixture.slot1
  const fromLower =
    slot.kind === 'match_winner' &&
    state.fixtures.find(f => f.id === slot.matchId)?.bracket === 'lower'
  return fromLower ? fixture.match.user1 : fixture.match.user2
}

function affectedResults(
  before: TournamentState,
  after: TournamentState,
  editing?: string
): TournamentFixture[] {
  return before.fixtures.filter(
    f =>
      f.id !== editing &&
      (decided(f.match) || isLiveCapture(f.match)) &&
      after.fixtures.some(
        next =>
          next.id === f.id &&
          (next.match.user1 !== f.match.user1 ||
            next.match.user2 !== f.match.user2 ||
            next.match.status !== f.match.status)
      )
  )
}

export function protectResults(
  before: TournamentState,
  after: TournamentState,
  editing?: string
): void {
  const affected = affectedResults(before, after, editing)
  if (affected.length)
    throw new Error(
      loc.no.tournament.downstream +
        affected.map(f => fixtureLabel(before, f)).join(', ')
    )
}

function placementScore(
  state: TournamentState,
  player: Participant,
  standing: Standing | undefined,
  bracket: TournamentFixture[],
  final: TournamentFixture | undefined
): number {
  const completed = !!final && decided(final.match)
  if (completed && final.match.winner === player.user)
    return STANDING_PRIORITY.CHAMPION
  if (
    completed &&
    (final.match.user1 === player.user || final.match.user2 === player.user)
  )
    return STANDING_PRIORITY.RUNNER_UP
  const loss = bracket
    .filter(
      fixture =>
        decided(fixture.match) &&
        (state.config.eliminationType === 'single' ||
          fixture.bracket === 'lower') &&
        fixture.match.winner !== player.user &&
        (fixture.match.user1 === player.user ||
          fixture.match.user2 === player.user)
    )
    .at(-1)
  if (loss) return STANDING_PRIORITY.ELIMINATED + loss.round
  if (standing?.qualifies) return STANDING_PRIORITY.QUALIFIED
  return STANDING_PRIORITY.GROUP_ONLY
}

function placementFixtures(
  state: TournamentState,
  score: number
): TournamentFixture[] {
  return state.fixtures.filter(fixture => {
    if (score === STANDING_PRIORITY.GROUP_ONLY)
      return fixture.bracket === 'group'
    return (
      (fixture.bracket === 'lower' ||
        (state.config.eliminationType === 'single' &&
          fixture.bracket === 'upper')) &&
      STANDING_PRIORITY.ELIMINATED + fixture.round === score
    )
  })
}

function activePlacementContenders(
  state: TournamentState,
  groups: Standing[],
  bracket: TournamentFixture[]
): Set<string> {
  const unresolved = groups
    .filter(row => !row.resolved && row.rank <= state.config.advancementCount)
    .map(row => row.user)
  const assigned = bracket
    .flatMap(fixture => [fixture.match.user1, fixture.match.user2])
    .filter(user => user !== null)
  return new Set([...unresolved, ...assigned])
}

function placementSettled(
  state: TournamentState,
  score: number,
  fixtures: TournamentFixture[],
  users: string[],
  contenders: Set<string>
): boolean {
  if (score === STANDING_PRIORITY.GROUP_ONLY)
    return groupComplete(state) && users.every(user => !contenders.has(user))
  return (
    score >= STANDING_PRIORITY.ELIMINATED &&
    score < STANDING_PRIORITY.RUNNER_UP &&
    stageComplete(fixtures)
  )
}

function overallStandings(state: TournamentState): {
  rows: { user: string; rank: number }[]
  completed: boolean
  needs: Map<string, boolean>
} {
  const needs = new Map<string, boolean>()
  const fixtures = state.fixtures.filter(f => !isInactiveFinalReset(f.match))
  const decidedAll = fixtures.every(f => decided(f.match))
  if (state.frozenAt && decidedAll) {
    const published = state.participants.flatMap(({ user, publishedRank }) =>
      publishedRank == null ? [] : [{ user, rank: publishedRank }]
    )
    if (published.length === state.participants.length) {
      published.sort((a, b) => a.rank - b.rank)
      if (published[0]?.rank === 1)
        return { rows: published, completed: true, needs }
    }
  }
  if (!state.frozenAt || !fixtures.length)
    return { rows: [], completed: false, needs }
  const bracket = fixtures.filter(f => f.bracket !== 'group')
  const final = bracket.at(-1)
  const groups = state.groups.flatMap(group => {
    const rows = groupStandings(state, group.id, !!final)
    return rows.map(row => ({
      ...row,
      headToHeadRank: final
        ? 0
        : row.rank - rows.findIndex(r => r.winPercentage === row.winPercentage),
    }))
  })
  const byUser = new Map(groups.map(row => [row.user, row]))
  const contenders = activePlacementContenders(state, groups, bracket)
  const placements = state.participants.map(player => {
    const standing = byUser.get(player.user)
    const score = placementScore(state, player, standing, bracket, final)
    const group = score === STANDING_PRIORITY.GROUP_ONLY ? standing : undefined
    return {
      user: player.user,
      score,
      winPercentage: group?.winPercentage ?? 0,
      headToHead: group?.headToHeadRank ?? 0,
    }
  })
  type Placement = (typeof placements)[number]
  const compare = (a: Placement, b: Placement) =>
    b.score - a.score ||
    b.winPercentage - a.winPercentage ||
    a.headToHead - b.headToHead
  placements.sort((a, b) => compare(a, b) || a.user.localeCompare(b.user))
  const rows: { user: string; rank: number }[] = []
  let completed = decidedAll
  for (let start = 0; start < placements.length;) {
    let end = start + 1
    while (
      end < placements.length &&
      compare(placements[start], placements[end]) === 0
    )
      end++
    const tied = placements.slice(start, end)
    const placement = placements[start].score
    const round = placementFixtures(state, placement)
    const ranked = rankTiedPlayers(
      tied.map(player => player.user),
      round.map(fixture => fixture.match),
      (users, offset) => {
        const settled = placementSettled(
          state,
          placement,
          round,
          users,
          contenders
        )
        if (!settled)
          return users.map(user => ({ user, rank: 1, resolved: false }))
        const required =
          !final && state.groups.length > 1 && start + offset === 0
        for (const user of users) needs.set(user, required)
        const places = rankLapTie(state, users, required)
        if (required && places.some(place => !place.resolved)) completed = false
        return places
      }
    )
    rows.push(
      ...ranked.map(row => ({ user: row.user, rank: start + row.rank }))
    )
    start = end
  }
  return { completed, rows, needs }
}

export function tieBreakerNeeds(
  state: TournamentState,
  placements?: Map<string, boolean>
): Map<string, boolean> {
  if (!state.config.tieBreakerTrack) return new Map()
  const needs = placements ?? overallStandings(state).needs
  if (state.config.advancementCount && groupComplete(state)) {
    for (const group of state.groups) {
      for (const row of groupStandings(state, group.id, false)) {
        if (!row.resolved)
          needs.set(row.user, row.rank <= state.config.advancementCount)
      }
    }
  }
  return needs
}

function playerSlot(fixture: TournamentFixture, key: 'user1' | 'user2'): Slot {
  return key === 'user1' ? fixture.slot1 : fixture.slot2
}

function isLiveCapture(match: Match): boolean {
  return (
    !!match.webhookCapture &&
    (match.status === 'in_progress' || match.status === 'draft')
  )
}

function editableSlots(fixture: TournamentFixture): ('user1' | 'user2')[] {
  if (isLiveCapture(fixture.match)) return []
  const keys: ('user1' | 'user2')[] = ['user1', 'user2']
  return keys.filter(key => {
    const slot = playerSlot(fixture, key)
    return (
      (fixture.bracket !== 'group' && slot.kind !== 'player') ||
      (fixture.match.status === 'planned' &&
        (!fixture.match[key] || !!slot.override))
    )
  })
}

export function editTournamentMatch(
  state: TournamentState,
  request: EditMatchRequest
): TournamentState {
  if (state.cancelled) throw new Error(loc.no.tournament.session)
  if (state.notReadyReason) throw new Error(loc.no.tournament.roster)
  const before = state
  state = structuredClone(state)
  const fixture = state.fixtures.find(f => f.match.id === request.id)
  if (!fixture) throw new Error(loc.no.tournament.invalid)
  if (
    request.deletedAt ||
    (request.session !== undefined &&
      request.session !== fixture.match.session) ||
    (request.stage !== undefined && request.stage !== fixture.match.stage)
  )
    throw new Error(loc.no.tournament.owned)
  if (isInactiveFinalReset(fixture.match))
    throw new Error(loc.no.tournament.result)
  setPlayerOverride(state, fixture, 'user1', request.user1)
  setPlayerOverride(state, fixture, 'user2', request.user2)
  const resolvedPlayers = resolveTournament(state)
  const match = resolvedPlayers.fixtures.find(f => f.id === fixture.id)?.match
  if (!match) throw new Error(loc.no.tournament.invalid)
  applyMatchResult(match, request)
  const resolved = resolveTournament(resolvedPlayers)
  protectResults(before, resolved, fixture.id)
  return resolved
}

export function seatWinner(match: Match): string | null {
  if (!match.webhookCapture || !match.winner) return match.winner
  return match.winner === match.user1 ? match.user2 : match.user1
}

export function swappedManualTimes(match: Match) {
  if (match.webhookCapture) return {}
  return {
    user1DurationMs: match.user2DurationMs,
    user2DurationMs: match.user1DurationMs,
    user1ChugDurationMs: match.user2ChugDurationMs,
    user2ChugDurationMs: match.user1ChugDurationMs,
  }
}

export function swapTournamentSeats(
  state: TournamentState,
  id: string
): TournamentState {
  if (state.cancelled) throw new Error(loc.no.tournament.session)
  if (state.notReadyReason) throw new Error(loc.no.tournament.roster)
  const before = state
  state = structuredClone(state)
  const fixture = state.fixtures.find(f => f.match.id === id)
  if (!fixture || !state.frozenAt) throw new Error(loc.no.tournament.invalid)
  if (isInactiveFinalReset(fixture.match))
    throw new Error(loc.no.tournament.result)
  fixture.match = {
    ...fixture.match,
    ...swappedManualTimes(fixture.match),
    updatedAt: new Date(),
  }
  ;[fixture.slot1, fixture.slot2] = [fixture.slot2, fixture.slot1]
  const moved = structuredClone(state)
  const winner = seatWinner(fixture.match)
  const movedFixture = moved.fixtures.find(f => f.id === fixture.id)
  if (movedFixture && winner !== fixture.match.winner) {
    movedFixture.match.winner = winner
    const resolved = resolveTournament(moved)
    if (!affectedResults(before, resolved, fixture.id).length) return resolved
  }
  const resolved = resolveTournament(state)
  protectResults(before, resolved, fixture.id)
  return resolved
}

function setPlayerOverride(
  state: TournamentState,
  fixture: TournamentFixture,
  key: 'user1' | 'user2',
  user: string | null | undefined
): void {
  if (user === undefined || user === fixture.match[key]) return
  const slot = playerSlot(fixture, key)
  if (!editableSlots(fixture).includes(key))
    throw new Error(loc.no.tournament.owned)
  if (
    user !== null &&
    !state.participants.some(
      player =>
        player.user === user &&
        (fixture.bracket !== 'group' ||
          slot.kind !== 'group_rank' ||
          player.groupId === slot.groupId)
    )
  )
    throw new Error(loc.no.tournament.invalidParticipant)
  slot.override = user ?? undefined
}

function applyMatchResult(match: Match, request: EditMatchRequest): void {
  if (match.user1 && match.user1 === match.user2)
    throw new Error(loc.no.match.error.same_user)
  const status = request.status ?? match.status
  const winner = request.winner === undefined ? match.winner : request.winner
  if (
    (!['planned', 'completed', 'cancelled'].includes(status) &&
      (!match.webhookCapture || status !== match.status)) ||
    (status !== 'planned' && (!match.user1 || !match.user2)) ||
    (winner !== null && winner !== match.user1 && winner !== match.user2) ||
    (status === 'planned' && winner) ||
    (status === 'completed' && !winner)
  )
    throw new Error(loc.no.tournament.result)
  Object.assign(match, { status, winner, updatedAt: new Date() })
  if (request.track !== undefined) {
    if (!request.track) throw new Error(loc.no.tournament.tracks)
    match.track = request.track
  }
  if (request.comment !== undefined) match.comment = request.comment
  if (request.duration !== undefined) match.duration = request.duration
  if (match.webhookCapture && status === 'planned') {
    Object.assign(match, {
      webhookCapture: null,
      duration: null,
      user1DurationMs: null,
      user2DurationMs: null,
      user1ChugDurationMs: null,
      user2ChugDurationMs: null,
    })
    return
  }
  if (request.user1DurationMs !== undefined)
    match.user1DurationMs = request.user1DurationMs
  if (request.user2DurationMs !== undefined)
    match.user2DurationMs = request.user2DurationMs
  if (request.user1ChugDurationMs !== undefined)
    match.user1ChugDurationMs = request.user1ChugDurationMs
  if (request.user2ChugDurationMs !== undefined)
    match.user2ChugDurationMs = request.user2ChugDurationMs
}

function groupCode(index: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  let code = ''
  for (
    let value = index + 1;
    value > 0;
    value = Math.floor((value - 1) / alphabet.length)
  )
    code = alphabet[(value - 1) % alphabet.length] + code
  return code || '?'
}

function fixtureLabel(
  state: TournamentState,
  fixture: TournamentFixture
): string {
  const siblings = state.fixtures.filter(
    f => f.bracket === fixture.bracket && f.match.stage === fixture.match.stage
  )
  return `${loc.no.match.stageCode(fixture.match.stage)}${String(siblings.indexOf(fixture) + 1).padStart(2, '0')}`
}

function slotLabel(state: TournamentState, slot: Slot): string {
  if (slot.kind === 'player') return ''
  if (slot.kind === 'group_rank') {
    return loc.no.tournament.groupSlot(
      slot.rank,
      groupCode(state.groups.find(g => g.id === slot.groupId)?.position ?? -1)
    )
  }
  const feeder = state.fixtures.find(f => f.id === slot.matchId)
  return `${slot.kind === 'match_winner' ? loc.no.tournament.winnerCode : loc.no.tournament.loserCode} ${feeder ? fixtureLabel(state, feeder) : '?'}`
}

function matchDetails(
  state: TournamentState,
  fixture: TournamentFixture
): Match {
  return {
    ...fixture.match,
    tournament: {
      id: state.id,
      groupId: fixture.groupId,
      bracket: fixture.bracket,
      round: fixture.round,
      feeders: [fixture.slot1, fixture.slot2].flatMap(slot => {
        if (!('matchId' in slot)) return []
        const feeder = state.fixtures.find(f => f.id === slot.matchId)
        return feeder ? [feeder.match.id] : []
      }),
      label: fixtureLabel(state, fixture),
      slot1: slotLabel(state, fixture.slot1),
      slot2: slotLabel(state, fixture.slot2),
      editableSlots: editableSlots(fixture),
      readOnly:
        !state.frozenAt ||
        state.cancelled ||
        !!state.notReadyReason ||
        isInactiveFinalReset(fixture.match),
      awarded: fixture.match.status === 'cancelled' && decided(fixture.match),
    },
  }
}

function groupDetails(
  state: TournamentState,
  group: TournamentGroup
): TournamentDetails['groups'][number] {
  const fixtures = state.fixtures.filter(
    fixture => fixture.bracket === 'group' && fixture.groupId === group.id
  )
  return {
    ...group,
    code: groupCode(group.position),
    standings: groupStandings(state, group.id),
    progress: progress(fixtures),
  }
}

function workloadSummary(
  state: TournamentState
): TournamentDetails['workloadSummary'] {
  const summary = {
    participants: state.participants.length,
    groups: state.groups.length,
    matches: state.fixtures.filter(f => !isInactiveFinalReset(f.match)).length,
    minMatches: 0,
    maxMatches: 0,
  }
  if (!state.fixtures.length) return summary
  const groupSizes = state.groups.map(
    group =>
      state.participants.filter(player => player.groupId === group.id).length
  )
  summary.minMatches = groupSizes.length ? Math.min(...groupSizes) - 1 : 0
  summary.maxMatches = groupSizes.length ? Math.max(...groupSizes) - 1 : 0
  const advancers = bracketSize(state.config, state.participants.length)
  if (!advancers) return summary
  const bracketRounds = Math.log2(advancers)
  const doubleElimination = state.config.eliminationType === 'double'
  if (!groupSizes.length || state.participants.length === advancers)
    summary.minMatches += doubleElimination ? 2 : 1
  summary.maxMatches += doubleElimination
    ? bracketRounds * 2 + 1
    : bracketRounds
  return summary
}

export function tournamentDetails(state: TournamentState): TournamentDetails {
  const active = state.fixtures.filter(f => !isInactiveFinalReset(f.match))
  const group = progress(state.fixtures.filter(f => f.bracket === 'group'))
  const overall = overallStandings(state)
  const needs = tieBreakerNeeds(state, overall.needs)
  return {
    status: state.frozenAt ? 'started' : 'draft',
    canConfigure: false,
    configKey: null,
    previewKey: null,
    id: state.id,
    config: state.config,
    cancelled: state.cancelled,
    notReadyReason: state.notReadyReason,
    participants: state.participants.toSorted(seedingOrder),
    groups: state.groups.map(group => groupDetails(state, group)),
    tieBreakers: state.tieBreakers
      .filter(lap => !lap.deletedAt)
      .map(lap => ({
        ...lap,
        required: lap.user ? (needs.get(lap.user) ?? false) : false,
      })),
    matches: state.fixtures.map(fixture => matchDetails(state, fixture)),
    standings: overall.rows,
    completed: !!state.frozenAt && overall.completed,
    progress: {
      ...progress(active),
      groupDecided: group.decided,
      groupTotal: group.total,
    },
    workloadSummary: workloadSummary(state),
    schedule: null,
  }
}
