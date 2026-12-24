import loc from '@common/locale/locales'
import { isMatchStage, type Match } from '@common/models/match'
import type { Session } from '@common/models/session'
import type {
  TournamentConfig,
  TournamentDetails,
} from '@common/models/tournament'
import { getSessionQueue } from '@common/utils/activeEntry'
import { formatEstimatedStart } from '@common/utils/date'
import { getTournamentStages, upperStage } from '@common/utils/tournament'
import { beforeAll, describe, expect, test } from 'bun:test'
import { and, eq, sql } from 'drizzle-orm'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  matches,
  timeEntries,
  tournamentMatches,
  tournamentMatchSlots,
  tournamentPlayers,
  tournamentStages,
  type MatchStage,
} from '../backend/database/schema'
import TournamentSource from '../backend/database/sources/tournament.source'
import WebhookSource from '../backend/database/sources/webhook.source'
import ActiveEntryManager from '../backend/src/managers/activeEntry.manager'
import MatchManager from '../backend/src/managers/match.manager'
import RatingManager from '../backend/src/managers/rating.manager'
import SessionManager from '../backend/src/managers/session.manager'
import TimeEntryManager from '../backend/src/managers/timeEntry.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import UserManager from '../backend/src/managers/user.manager'
import { broadcastTournaments, db } from './setup'
import {
  assertResponse,
  createRsvps,
  createSession,
  createTracks,
  createUser,
  login,
} from './utils'

type TestMatch = {
  id: string
  stage: MatchStage | null
  user1: string | null
  user2: string | null
  winner: string | null
  status: Match['status']
  track: number | null
  setWinner(name: string): Promise<void>
  reopen(): Promise<void>
  setPlayers(players: Partial<Pick<Match, 'user1' | 'user2'>>): Promise<void>
  swapSeats(): Promise<void>
}

test('Match stages accept named rounds and valid extended bracket sizes', () => {
  for (const stage of ['group', 'grand_final_reset', 'round_32', 'round_64'])
    expect(isMatchStage(stage)).toBe(true)
  for (const stage of [null, 'unknown', 'round_16', 'round_48', 'round_032'])
    expect(isMatchStage(stage)).toBe(false)
})

async function CreateTournament(options: {
  config: Omit<
    TournamentConfig,
    | 'session'
    | 'stageTracks'
    | 'tieBreakerTrack'
    | 'owner'
    | 'previewVisibility'
  >
  tracks: number
  users: string[]
}) {
  const players = options.users.map((name, index) =>
    createUser(name, index === 0 ? 'admin' : 'user', name)
  )
  const socket = await login(players[0])
  const tracks = createTracks(options.tracks)
  const session = await createSession(
    socket,
    await createRsvps({ yes: players.length, no: 0, maybe: 0 }, players)
  )
  const config: TournamentConfig = {
    ...options.config,
    session: session.id,
    owner: players[0].id,
    previewVisibility: 'visible',
    stageTracks: {},
    tieBreakerTrack: tracks[0].id,
  }
  for (const stage of getTournamentStages(config, players.length))
    config.stageTracks[stage] = tracks.map(track => track.id)

  const draft = await TournamentManager.onCreate(socket, {
    session: session.id,
  })
  assertResponse(draft)
  assert(draft.details?.configKey)
  const saved = await TournamentManager.onUpdate(socket, {
    config,
    configKey: draft.details.configKey,
  })
  assertResponse(saved)
  assert(saved.details?.previewKey)
  assert.equal(saved.details.status, 'draft')
  assertResponse(
    await TournamentManager.onStart(socket, {
      session: session.id,
      previewKey: saved.details.previewKey,
    })
  )
  await assert.rejects(
    SessionManager.onCreateSession(socket, {
      type: 'CreateSessionRequest',
      id: session.id,
      name: 'Duplicate Cup',
      date: new Date(0),
    })
  )
  assert.equal((await SessionManager.getSession(session.id))?.name, 'Test Cup')

  async function getDetails(): Promise<TournamentDetails> {
    const response = await TournamentManager.onGet(socket, {
      session: session.id,
    })
    assertResponse(response)
    assert(response.details)
    return response.details
  }

  async function getMatches(stage: MatchStage): Promise<TestMatch[]> {
    const details = await getDetails()
    return details.matches
      .filter(match => match.stage === stage)
      .map(match => ({
        id: match.id,
        stage: match.stage,
        user1: match.user1,
        user2: match.user2,
        winner: match.winner,
        status: match.status,
        track:
          Number(tracks.find(track => track.id === match.track)?.name) || null,
        async setWinner(name: string): Promise<void> {
          await MatchManager.onEditMatch(socket, {
            type: 'EditMatchRequest',
            id: match.id,
            status: 'completed',
            winner: name,
          }).then(assertResponse)
        },
        async reopen(): Promise<void> {
          await MatchManager.onEditMatch(socket, {
            type: 'EditMatchRequest',
            id: match.id,
            status: 'planned',
            winner: null,
          }).then(assertResponse)
        },
        async setPlayers(
          players: Partial<Pick<Match, 'user1' | 'user2'>>
        ): Promise<void> {
          await MatchManager.onEditMatch(socket, {
            type: 'EditMatchRequest',
            id: match.id,
            ...players,
          }).then(assertResponse)
        },
        async swapSeats(): Promise<void> {
          await MatchManager.onSwapMatchSeats(socket, {
            type: 'SwapMatchSeatsRequest',
            id: match.id,
          }).then(assertResponse)
        },
      }))
  }

  async function getMatch(stage: MatchStage): Promise<TestMatch> {
    const matches = await getMatches(stage)
    assert.equal(matches.length, 1, `Expected one ${stage} match`)
    return matches[0]
  }

  return {
    socket,
    players,
    session,
    async editLap(
      user: string,
      updates: {
        duration?: number
        status?: 'completed' | 'cancelled' | 'planned'
      }
    ) {
      const lap = (await getDetails()).tieBreakers.find(
        lap => lap.user === user
      )
      assert(lap, `Missing lap: ${user}`)
      const { onEditTimeEntry } = TimeEntryManager
      await onEditTimeEntry(socket, {
        type: 'EditTimeEntryRequest',
        id: lap.id,
        ...updates,
      }).then(assertResponse)
    },
    getMatches,
    getMatch,
    getState: getDetails,
    async getGroup(code: string): Promise<TournamentDetails['groups'][number]> {
      const group = (await getDetails()).groups.find(
        group => group.code === code
      )
      assert(group, `Unknown group: ${code}`)
      return group
    },
  }
}

function attachCapture(matchId: string, session: string): void {
  const capture = randomUUID()
  WebhookSource.createCapture({
    id: capture,
    gameId: capture,
    session,
    totalPlayers: 2,
    sourceGame: 'turbo',
    pluginName: 'TM Webhooks',
    pluginVersion: '1.0.0',
  })
  db.update(matches)
    .set({ webhookCapture: capture })
    .where(eq(matches.id, matchId))
    .run()
}

function getAdvancement(
  details: TournamentDetails
): Record<string, (string | null)[]> {
  const label = (id: string | null | undefined) =>
    details.matches.find(match => match.id === id)?.tournament?.label ?? null
  return Object.fromEntries(
    details.matches
      .filter(match => match.stage !== 'group')
      .map(({ tournament }) => [
        tournament?.label ?? '',
        [label(tournament?.winnerTo), label(tournament?.loserTo)],
      ])
  )
}

async function setWinners(
  matches: TestMatch[],
  names: string[]
): Promise<void> {
  assert.equal(matches.length, names.length, 'Provide one winner per match')
  for (const [index, match] of matches.entries())
    await match.setWinner(names[index])
}

async function setResults(
  matches: TestMatch[],
  results: Record<string, string[]>
): Promise<void> {
  for (const [winner, opponents] of Object.entries(results)) {
    for (const opponent of opponents) {
      const match = matches.find(
        match =>
          [match.user1, match.user2].includes(winner) &&
          [match.user1, match.user2].includes(opponent)
      )
      assert(match, `Missing match: ${winner} vs ${opponent}`)
      await match.setWinner(winner)
    }
  }
}

test('published places require a full list and decided matches', async () => {
  const cup = await CreateTournament({
    config: { groupsCount: 2, advancementCount: 1, eliminationType: 'single' },
    tracks: 1,
    users: ['published-a', 'published-b', 'published-c', 'published-d'],
  })
  for (const match of await cup.getMatches('group')) {
    assert(match.user1)
    await match.setWinner(match.user1)
  }
  const final = await cup.getMatch('final')
  assert(final.user1 && final.user2)
  await final.setWinner(final.user1)
  const calculated = await cup.getState()
  const others = cup.players
    .map(player => player.id)
    .filter(id => id !== final.user1 && id !== final.user2)
  const order = [final.user1, final.user2, ...others.reverse()]
  for (const [index, user] of order.entries()) {
    expect((await cup.getState()).standings).toEqual(calculated.standings)
    db.update(tournamentPlayers)
      .set({ publishedRank: index + 1 })
      .where(eq(tournamentPlayers.user, user))
      .run()
  }
  const published = order.map((user, index) => ({ user, rank: index + 1 }))
  expect(published).not.toEqual(calculated.standings)
  expect((await cup.getState()).standings).toEqual(published)
  await final.reopen()
  expect((await cup.getState()).completed).toBe(false)
})

describe('Complete simple tournament', () => {
  let tournament: Awaited<ReturnType<typeof CreateTournament>>

  test.serial('Create tournament', async () => {
    // Arrange
    const config: Parameters<typeof CreateTournament>[0] = {
      config: {
        groupsCount: 4,
        advancementCount: 1,
        eliminationType: 'single',
      },
      tracks: 1,
      users: [
        'alice',
        'bob',
        'charlie',
        'daniel',
        'erin',
        'frank',
        'grace',
        'hugo',
      ],
    }
    const planned = { status: 'planned', winner: null, track: 1 }
    const unresolved = { ...planned, user1: null, user2: null }

    // Act
    tournament = await CreateTournament(config)

    // Assert
    expect(await tournament.getState()).toMatchObject({
      config: config.config,
      completed: false,
      progress: { decided: 0, total: 7, groupDecided: 0, groupTotal: 4 },
    })
    expect(await tournament.getMatches('group')).toMatchObject([
      { ...planned, user1: 'alice', user2: 'hugo' },
      { ...planned, user1: 'bob', user2: 'grace' },
      { ...planned, user1: 'charlie', user2: 'frank' },
      { ...planned, user1: 'daniel', user2: 'erin' },
    ])
    expect(await tournament.getMatches('semi')).toMatchObject([
      unresolved,
      unresolved,
    ])
    expect(await tournament.getMatch('final')).toMatchObject(unresolved)
  })

  test.serial('Bracket matches name the next match', async () => {
    const details = await tournament.getState()

    expect(getAdvancement(details)).toEqual({
      SF01: ['F01', null],
      SF02: ['F01', null],
      F01: [null, null],
    })
    expect(
      details.matches.map(({ tournament }) => [
        tournament?.bracket,
        tournament?.round,
      ])
    ).toEqual([
      ['group', 0],
      ['group', 0],
      ['group', 0],
      ['group', 0],
      ['upper', 1],
      ['upper', 1],
      ['upper', 2],
    ])
  })

  test.serial('Complete group stage', async () => {
    // Arrange
    const matches = await tournament.getMatches('group')

    // Act
    await setWinners(matches, ['alice', 'bob', 'charlie', 'daniel'])

    // Assert
    expect(await tournament.getMatches('group')).toMatchObject([
      { winner: 'alice', status: 'completed' },
      { winner: 'bob', status: 'completed' },
      { winner: 'charlie', status: 'completed' },
      { winner: 'daniel', status: 'completed' },
    ])
    expect(await tournament.getMatches('semi')).toMatchObject([
      { user1: 'alice', user2: 'daniel', status: 'planned' },
      { user1: 'bob', user2: 'charlie', status: 'planned' },
    ])
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
      status: 'planned',
    })
    expect(await tournament.getState()).toMatchObject({
      completed: false,
      progress: { decided: 4 },
    })
  })

  test.serial('Save manual times on a tournament match', async () => {
    // Arrange
    const [match] = await tournament.getMatches('group')
    const times = {
      user1DurationMs: 61_234,
      user2DurationMs: 62_345,
      user1ChugDurationMs: 7_014,
      user2ChugDurationMs: 8_125,
    }

    // Act
    await MatchManager.onEditMatch(tournament.socket, {
      type: 'EditMatchRequest',
      id: match.id,
      ...times,
    }).then(assertResponse)

    // Assert
    const saved = (await MatchManager.getAllMatches()).find(
      m => m.id === match.id
    )
    expect(saved).toMatchObject({ ...times, winner: 'alice' })
  })

  test.serial('Complete semifinals', async () => {
    // Arrange
    const matches = await tournament.getMatches('semi')

    // Act
    await setWinners(matches, ['alice', 'bob'])

    // Assert
    expect(await tournament.getMatches('semi')).toMatchObject([
      { winner: 'alice', status: 'completed' },
      { winner: 'bob', status: 'completed' },
    ])
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'alice',
      user2: 'bob',
      status: 'planned',
    })
    expect(await tournament.getState()).toMatchObject({
      completed: false,
      progress: { decided: 6 },
    })
  })

  test.serial(
    'Swapping a captured group match keeps decided semis',
    async () => {
      // Arrange
      const [group] = await tournament.getMatches('group')
      attachCapture(group.id, tournament.session.id)

      // Act
      await group.swapSeats()

      // Assert
      expect((await tournament.getMatches('group'))[0]).toMatchObject({
        user1: group.user2,
        user2: group.user1,
        winner: 'alice',
      })
      expect(await tournament.getMatches('semi')).toMatchObject([
        { user1: 'alice', user2: 'daniel', winner: 'alice' },
        { user1: 'bob', user2: 'charlie', winner: 'bob' },
      ])
    }
  )

  test.serial(
    'Swapping a captured semi moves the winner to the seat',
    async () => {
      // Arrange
      const [semi] = await tournament.getMatches('semi')
      attachCapture(semi.id, tournament.session.id)

      // Act
      await semi.swapSeats()

      // Assert
      expect((await tournament.getMatches('semi'))[0]).toMatchObject({
        user1: 'daniel',
        user2: 'alice',
        winner: 'daniel',
      })
      expect(await tournament.getMatch('final')).toMatchObject({
        user1: 'daniel',
        user2: 'bob',
      })
      await (await tournament.getMatches('semi'))[0].swapSeats()
      expect(await tournament.getMatch('final')).toMatchObject({
        user1: 'alice',
        user2: 'bob',
      })
    }
  )

  test.serial('Blocked edits name the dependent match', async () => {
    // Arrange
    const [group] = await tournament.getMatches('group')

    // Act & Assert
    await assert.rejects(group.reopen(), {
      message: loc.no.tournament.downstream + 'SF01, SF02',
    })
  })

  test.serial('Complete final', async () => {
    // Arrange
    const final = await tournament.getMatch('final')

    // Act
    await final.setWinner('alice')

    // Assert
    expect(await tournament.getMatch('final')).toMatchObject({
      winner: 'alice',
      status: 'completed',
    })
  })

  test.serial('Verify final result and tournament state', async () => {
    // Arrange
    const expected = {
      completed: true,
      status: 'started',
      cancelled: false,
      notReadyReason: null,
      progress: { decided: 7, total: 7, groupDecided: 4, groupTotal: 4 },
      standings: [
        { user: 'alice', rank: 1 },
        { user: 'bob', rank: 2 },
        { user: 'charlie', rank: 3 },
        { user: 'daniel', rank: 3 },
        { user: 'erin', rank: 5 },
        { user: 'frank', rank: 5 },
        { user: 'grace', rank: 5 },
        { user: 'hugo', rank: 5 },
      ],
    }

    // Act
    const state = await tournament.getState()

    // Assert
    expect(state).toMatchObject(expected)
    expect(state.tieBreakers).toHaveLength(6)
    expect(
      state.tieBreakers.every(lap => !lap.required && lap.status === 'planned')
    ).toBe(true)
    await tournament.editLap('charlie', { status: 'cancelled' })
    expect(
      (await tournament.getState()).tieBreakers.filter(
        lap => lap.status === 'cancelled'
      )
    ).toHaveLength(1)
    await tournament.editLap('daniel', { status: 'cancelled' })
    expect(
      (await tournament.getState()).standings.filter(row =>
        ['charlie', 'daniel'].includes(row.user)
      )
    ).toEqual([
      { user: 'charlie', rank: 3 },
      { user: 'daniel', rank: 3 },
    ])
    for (const [index, user] of ['erin', 'frank', 'grace', 'hugo'].entries()) {
      await tournament.editLap(user, { duration: 10000 + index * 1000 })
      if (index === 0)
        expect((await tournament.getState()).standings.slice(4)).toEqual([
          { user: 'erin', rank: 5 },
          { user: 'frank', rank: 6 },
          { user: 'grace', rank: 6 },
          { user: 'hugo', rank: 6 },
        ])
    }
    expect((await tournament.getState()).standings.slice(4)).toEqual([
      { user: 'erin', rank: 5 },
      { user: 'frank', rank: 6 },
      { user: 'grace', rank: 7 },
      { user: 'hugo', rank: 8 },
    ])
    const ids = (await tournament.getState()).tieBreakers
      .map(lap => lap.id)
      .sort()
    TournamentManager.reconcileAll()
    expect(
      (await tournament.getState()).tieBreakers.map(lap => lap.id).sort()
    ).toEqual(ids)
  })
})

describe('Complete double elimination tournament with a manual tie-break', () => {
  let tournament: Awaited<ReturnType<typeof CreateTournament>>

  beforeAll(async () => {
    tournament = await CreateTournament({
      config: {
        groupsCount: 4,
        advancementCount: 2,
        eliminationType: 'double',
      },
      tracks: 2,
      users: [
        'amy',
        'ben',
        'cora',
        'drew',
        'eve',
        'finn',
        'gina',
        'hal',
        'ivy',
        'jack',
        'kate',
        'liam',
        'mia',
      ],
    })
  })

  test.serial('Bracket matches send losers to the lower bracket', async () => {
    expect(getAdvancement(await tournament.getState())).toEqual({
      QF01: ['SF01', 'LQF01'],
      QF02: ['SF01', 'LQF01'],
      QF03: ['SF02', 'LQF02'],
      QF04: ['SF02', 'LQF02'],
      SF01: ['F01', 'LSF02'],
      SF02: ['F01', 'LSF01'],
      F01: ['GF01', 'LF01'],
      LQF01: ['LSF01', null],
      LQF02: ['LSF02', null],
      LSF01: ['LSF03', null],
      LSF02: ['LSF03', null],
      LSF03: ['LF01', null],
      LF01: ['GF01', null],
      GF01: ['GFR01', 'GFR01'],
      GFR01: [null, null],
    })
  })

  test.serial('Triangle tie blocks quarterfinals', async () => {
    // Arrange
    const matches = await tournament.getMatches('group')
    const results = {
      amy: ['hal', 'ivy'],
      hal: ['ivy'],
      ben: ['gina'],
      gina: ['jack'],
      jack: ['ben'],
      cora: ['finn', 'kate'],
      finn: ['kate'],
      drew: ['eve', 'liam', 'mia'],
      eve: ['liam', 'mia'],
      liam: ['mia'],
    }
    const tied = {
      rank: 1,
      wins: 1,
      losses: 1,
      resolved: false,
      qualifies: false,
    }

    // Act
    await setResults(matches, results)

    // Assert
    expect((await tournament.getGroup('B')).standings).toMatchObject([
      { ...tied, user: 'ben' },
      { ...tied, user: 'gina' },
      { ...tied, user: 'jack' },
    ])
    expect(await tournament.getMatches('quarter')).toMatchObject([
      { user1: 'amy', user2: 'eve' },
      { user1: 'cora', user2: null },
      { user1: null, user2: 'finn' },
      { user1: 'drew', user2: 'hal' },
    ])
  })

  test.serial('Choose tied players manually', async () => {
    // Arrange
    const quarters = await tournament.getMatches('quarter')

    // Act
    await quarters[1].setPlayers({ user2: 'gina' })
    await quarters[2].setPlayers({ user1: 'ben' })

    // Assert
    expect(await tournament.getMatches('quarter')).toMatchObject([
      { user1: 'amy', user2: 'eve' },
      { user1: 'cora', user2: 'gina' },
      { user1: 'ben', user2: 'finn' },
      { user1: 'drew', user2: 'hal' },
    ])
  })

  test.serial('Quarterfinal losers enter lower bracket', async () => {
    // Arrange
    const quarters = await tournament.getMatches('quarter')

    // Act
    await setWinners(quarters, ['amy', 'cora', 'ben', 'drew'])

    // Assert
    expect(await tournament.getMatches('loser_quarter')).toMatchObject([
      { user1: 'eve', user2: 'gina', status: 'planned' },
      { user1: 'finn', user2: 'hal', status: 'planned' },
    ])
  })

  test.serial('Complete lower quarterfinals', async () => {
    // Arrange
    const lowerQuarters = await tournament.getMatches('loser_quarter')

    // Act
    await setWinners(lowerQuarters, ['gina', 'finn'])

    // Assert
    expect(await tournament.getMatches('loser_semi')).toMatchObject([
      { user1: 'gina', user2: null },
      { user1: 'finn', user2: null },
      { user1: null, user2: null },
    ])
  })

  test.serial('Upper semifinal losers drop down', async () => {
    // Arrange
    const semifinals = await tournament.getMatches('semi')

    // Act
    await setWinners(semifinals, ['amy', 'ben'])

    // Assert
    expect(await tournament.getMatches('loser_semi')).toMatchObject([
      { user1: 'gina', user2: 'drew' },
      { user1: 'finn', user2: 'cora' },
      { user1: null, user2: null },
    ])
  })

  test.serial('Complete lower semifinals', async () => {
    // Arrange
    const lowerSemifinals = await tournament.getMatches('loser_semi')

    // Act
    await lowerSemifinals[0].setWinner('drew')
    await lowerSemifinals[1].setWinner('cora')
    await lowerSemifinals[2].setWinner('cora')

    // Assert
    expect(await tournament.getMatch('loser_final')).toMatchObject({
      user1: 'cora',
      user2: null,
    })
  })

  test.serial('Upper final loser gets a second chance', async () => {
    // Arrange
    const final = await tournament.getMatch('final')

    // Act
    await final.setWinner('amy')

    // Assert
    expect(await tournament.getMatch('loser_final')).toMatchObject({
      user1: 'cora',
      user2: 'ben',
    })
    expect(await tournament.getMatch('grand_final')).toMatchObject({
      user1: 'amy',
      user2: null,
    })
  })

  test.serial('Lower champion reaches grand final', async () => {
    // Arrange
    const lowerFinal = await tournament.getMatch('loser_final')

    // Act
    await lowerFinal.setWinner('ben')

    // Assert
    expect(await tournament.getMatch('grand_final')).toMatchObject({
      user1: 'amy',
      user2: 'ben',
      status: 'planned',
    })
    expect(await tournament.getMatch('grand_final_reset')).toMatchObject({
      user1: null,
      user2: null,
      winner: null,
    })
  })

  test.serial('Swap grand final seats', async () => {
    // Arrange
    const grandFinal = await tournament.getMatch('grand_final')

    // Act
    await grandFinal.swapSeats()

    // Assert
    expect(await tournament.getMatch('grand_final')).toMatchObject({
      user1: 'ben',
      user2: 'amy',
      status: 'planned',
    })
  })

  test.serial('Grand final forces a reset', async () => {
    // Arrange
    const grandFinal = await tournament.getMatch('grand_final')

    // Act
    await grandFinal.setWinner('ben')

    // Assert
    expect(await tournament.getMatch('grand_final_reset')).toMatchObject({
      user1: 'ben',
      user2: 'amy',
      status: 'planned',
    })
    expect(await tournament.getState()).toMatchObject({
      completed: false,
      progress: { decided: 29, total: 30 },
    })
  })

  test.serial('Reset decides final standings', async () => {
    // Arrange
    const reset = await tournament.getMatch('grand_final_reset')

    // Act
    await reset.setWinner('ben')

    // Assert
    expect(await tournament.getMatch('grand_final_reset')).toMatchObject({
      winner: 'ben',
      status: 'completed',
    })
    const state = await tournament.getState()
    expect(state).toMatchObject({
      completed: true,
      progress: { decided: 30, total: 30, groupDecided: 15, groupTotal: 15 },
    })
    expect(state.standings.slice(0, 8)).toEqual([
      { user: 'ben', rank: 1 },
      { user: 'amy', rank: 2 },
      { user: 'cora', rank: 3 },
      { user: 'drew', rank: 4 },
      { user: 'finn', rank: 5 },
      { user: 'gina', rank: 5 },
      { user: 'eve', rank: 7 },
      { user: 'hal', rank: 7 },
    ])
  })
})

test.serial(
  'Simple tournament advances a victory circle using required lap times',
  async () => {
    const tournament = await CreateTournament({
      config: {
        groupsCount: 1,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 1,
      users: ['tie-a', 'tie-b', 'tie-c', 'tie-d'],
    })
    const groups = await tournament.getMatches('group')
    await setResults(groups, {
      'tie-a': ['tie-b', 'tie-d'],
      'tie-b': ['tie-c', 'tie-d'],
      'tie-c': ['tie-a', 'tie-d'],
    })
    let state = await tournament.getState()
    expect(state.tieBreakers).toHaveLength(3)
    expect(
      state.tieBreakers.every(lap => lap.status === 'planned' && lap.required)
    ).toBe(true)
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
    })
    expect(
      state.groups[0].standings.every(row => row.explanation === null)
    ).toBe(true)
    const ids = state.tieBreakers.map(lap => lap.id).sort()
    const reopened = groups.find(
      match =>
        [match.user1, match.user2].includes('tie-c') &&
        [match.user1, match.user2].includes('tie-d')
    )
    assert(reopened)
    await reopened.reopen()
    expect((await tournament.getState()).tieBreakers).toHaveLength(0)
    await reopened.setWinner('tie-c')
    expect(
      (await tournament.getState()).tieBreakers.map(lap => lap.id).sort()
    ).toEqual(ids)
    await tournament.editLap('tie-a', { duration: 30000 })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
    })
    await tournament.editLap('tie-b', { duration: 20000 })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
    })
    await tournament.editLap('tie-c', { duration: 10000 })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'tie-c',
      user2: 'tie-b',
    })
    expect(
      (await tournament.getState()).groups[0].standings
        .slice(0, 3)
        .map(row => row.explanation)
    ).toEqual(['tie_breaker', 'tie_breaker', 'tie_breaker'])
    expect(
      TimeEntryManager.getAllLatestAfterSession(tournament.session.id)
        .map(lap => lap.user)
        .sort()
    ).toEqual(['tie-a', 'tie-b', 'tie-c'])
    expect(RatingManager.getUserRatings('tie-c')).toBeDefined()
    await (await tournament.getMatch('final')).setWinner('tie-c')
    state = await tournament.getState()
    expect(state.completed).toBe(true)
    expect(state.progress).toMatchObject({ decided: 7, total: 7 })
    expect(state.tieBreakers).toHaveLength(3)
    expect(state.standings).toEqual([
      { user: 'tie-c', rank: 1 },
      { user: 'tie-b', rank: 2 },
      { user: 'tie-a', rank: 3 },
      { user: 'tie-d', rank: 4 },
    ])
    await assert.rejects(tournament.editLap('tie-a', { duration: 5000 }))
    expect(
      (await tournament.getState()).tieBreakers.find(
        lap => lap.user === 'tie-a'
      )?.duration
    ).toBe(30000)
  }
)

test.serial(
  'Group tie stays undecided until every tied player drives their lap',
  async () => {
    const tournament = await CreateTournament({
      config: {
        groupsCount: 2,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 1,
      users: [
        'pending-1',
        'pending-2',
        'pending-3',
        'pending-4',
        'pending-5',
        'pending-6',
      ],
    })
    const [clean, tied] = (await tournament.getState()).groups.map(group =>
      group.standings.map(row => row.user)
    )
    const groups = await tournament.getMatches('group')
    await setResults(groups, {
      [clean[0]]: [clean[1], clean[2]],
      [clean[1]]: [clean[2]],
      [tied[0]]: [tied[1]],
      [tied[1]]: [tied[2]],
      [tied[2]]: [tied[0]],
    })
    const semiPlayers = async (): Promise<(string | null)[][]> =>
      (await tournament.getMatches('semi')).map(match => [
        match.user1,
        match.user2,
      ])
    const tiedStandings = async () =>
      (await tournament.getState()).groups
        .flatMap(group => group.standings)
        .filter(row => tied.includes(row.user))

    await tournament.editLap(tied[0], { duration: 10000 })

    expect(await tiedStandings()).toHaveLength(3)
    for (const row of await tiedStandings())
      expect(row).toMatchObject({ resolved: false, qualifies: false })
    expect(await semiPlayers()).toEqual([
      [clean[0], null],
      [null, clean[1]],
    ])

    await tournament.editLap(tied[1], { duration: 8000 })
    await tournament.editLap(tied[2], { duration: 12000 })

    expect(await semiPlayers()).toEqual([
      [clean[0], tied[0]],
      [tied[1], clean[1]],
    ])
    for (const row of await tiedStandings()) expect(row.resolved).toBe(true)
  }
)

test.serial(
  'Mandatory cancellations are individual and equal times use frozen ranking',
  async () => {
    const tournament = await CreateTournament({
      config: {
        groupsCount: 1,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 1,
      users: ['cancel-a', 'cancel-b', 'cancel-c', 'cancel-d'],
    })
    await setResults(await tournament.getMatches('group'), {
      'cancel-a': ['cancel-b', 'cancel-d'],
      'cancel-b': ['cancel-c', 'cancel-d'],
      'cancel-c': ['cancel-a', 'cancel-d'],
    })
    const lap = (await tournament.getState()).tieBreakers.find(
      lap => lap.user === 'cancel-b'
    )
    assert(lap)
    const owner = tournament.players.find(player => player.id === 'cancel-b')
    assert(owner)
    await assert.rejects(
      TimeEntryManager.onEditTimeEntry(await login(owner), {
        type: 'EditTimeEntryRequest',
        id: lap.id,
        status: 'cancelled',
      })
    )
    await tournament.editLap('cancel-c', { status: 'cancelled' })
    expect(
      (await tournament.getState()).tieBreakers.filter(
        lap => lap.status === 'planned'
      )
    ).toHaveLength(2)
    await tournament.editLap('cancel-a', { duration: 10000 })
    await tournament.editLap('cancel-b', { duration: 10000 })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'cancel-a',
      user2: 'cancel-b',
    })
    expect(
      TimeEntryManager.getAllLatestAfterSession(tournament.session.id).some(
        lap => lap.user === 'cancel-c'
      )
    ).toBe(false)
    await tournament.editLap('cancel-c', { status: 'planned' })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
    })
    await tournament.editLap('cancel-c', {
      duration: 5000,
      status: 'cancelled',
    })
    expect(
      (await tournament.getState()).tieBreakers.find(
        lap => lap.user === 'cancel-c'
      )?.status
    ).toBe('completed')
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'cancel-c',
      user2: 'cancel-a',
    })

    const track = (await tournament.getState()).config.tieBreakerTrack
    assert(track)
    await assert.rejects(
      TimeEntryManager.onPostTimeEntry(tournament.socket, {
        type: 'CreateTimeEntryRequest',
        id: 'client-managed-tie-breaker',
        user: 'cancel-a',
        session: tournament.session.id,
        track,
        tieBreaker: true,
      })
    )
    for (const requestedStatus of ['planned', 'cancelled']) {
      const status: 'planned' | 'cancelled' =
        requestedStatus === 'planned' ? 'planned' : 'cancelled'
      const id = `positive-duration-${status}`
      await TimeEntryManager.onPostTimeEntry(tournament.socket, {
        type: 'CreateTimeEntryRequest',
        id,
        tieBreaker: false,
        user: 'cancel-a',
        track,
        duration: 1000,
        status,
      }).then(assertResponse)
      expect(
        (await TimeEntryManager.getAllTimeEntries()).find(lap => lap.id === id)
          ?.status
      ).toBe('completed')
      await TimeEntryManager.onEditTimeEntry(tournament.socket, {
        type: 'EditTimeEntryRequest',
        id,
        status,
      }).then(assertResponse)
      expect(
        (await TimeEntryManager.getAllTimeEntries()).find(lap => lap.id === id)
          ?.status
      ).toBe('completed')
      await TimeEntryManager.onEditTimeEntry(tournament.socket, {
        type: 'EditTimeEntryRequest',
        id,
        duration: null,
        status,
      }).then(assertResponse)
      expect(
        (await TimeEntryManager.getAllTimeEntries()).find(lap => lap.id === id)
          ?.status
      ).toBe(status)
      await TimeEntryManager.onEditTimeEntry(tournament.socket, {
        type: 'EditTimeEntryRequest',
        id,
        duration: 2000,
        status,
      }).then(assertResponse)
      expect(
        (await TimeEntryManager.getAllTimeEntries()).find(lap => lap.id === id)
          ?.status
      ).toBe('completed')
    }
  }
)

test.serial(
  'Multiple mandatory cancellations fall back to ranking and survive reopening',
  async () => {
    const tournament = await CreateTournament({
      config: {
        groupsCount: 1,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 1,
      users: ['fallback-a', 'fallback-b', 'fallback-c', 'fallback-d'],
    })
    const matches = await tournament.getMatches('group')
    await setResults(matches, {
      'fallback-a': ['fallback-b', 'fallback-d'],
      'fallback-b': ['fallback-c', 'fallback-d'],
      'fallback-c': ['fallback-a', 'fallback-d'],
    })
    const ids = (await tournament.getState()).tieBreakers
      .map(lap => lap.id)
      .sort()
    for (const user of ['fallback-a', 'fallback-b', 'fallback-c'])
      await tournament.editLap(user, { status: 'cancelled' })
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'fallback-a',
      user2: 'fallback-b',
    })
    const reopened = matches.find(
      match =>
        [match.user1, match.user2].includes('fallback-c') &&
        [match.user1, match.user2].includes('fallback-d')
    )
    assert(reopened)
    await reopened.reopen()
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: null,
      user2: null,
    })
    await reopened.setWinner('fallback-c')
    const state = await tournament.getState()
    expect(state.tieBreakers.map(lap => lap.id).sort()).toEqual(ids)
    expect(state.tieBreakers.every(lap => lap.status === 'cancelled')).toBe(
      true
    )
    expect(await tournament.getMatch('final')).toMatchObject({
      user1: 'fallback-a',
      user2: 'fallback-b',
    })
  }
)

test.serial(
  'Groups-only drafts refresh after signups and reject stale starts',
  async () => {
    const players = Array.from({ length: 4 }, (_, index) =>
      createUser(
        `draft-refactor-${Bun.randomUUIDv7()}`,
        index === 0 ? 'admin' : 'user'
      )
    )
    const socket = await login(players[0])
    const session = await createSession(socket, [])
    const tracks = createTracks(1)
    const created = await TournamentManager.onCreate(socket, {
      session: session.id,
    })
    assertResponse(created)
    assert(created.details?.configKey)
    const config = {
      ...created.details.config,
      groupsCount: 2,
      advancementCount: 2,
      tieBreakerTrack: tracks[0].id,
    }
    for (const stage of getTournamentStages(config, players.length))
      config.stageTracks[stage] = [tracks[0].id]
    const draft = await TournamentManager.onUpdate(socket, {
      config,
      configKey: created.details.configKey,
    })
    assertResponse(draft)
    assert(draft.details?.previewKey)
    expect(draft.details.groups).toHaveLength(2)
    expect(draft.details.matches).toEqual([])
    expect(draft.details.notReadyReason).toBe(loc.no.tournament.awaitingSignups)
    expect(draft.details.workloadSummary).toMatchObject({
      minMatches: 0,
      maxMatches: 0,
    })
    expect(TournamentSource.loadTournament(session.id)).toBeNull()
    await assert.rejects(
      TournamentManager.onStart(socket, {
        session: session.id,
        previewKey: draft.details.previewKey,
      })
    )
    for (const player of players) {
      assertResponse(
        await SessionManager.onRsvpSession(socket, {
          type: 'RsvpSessionRequest',
          session: session.id,
          user: player.id,
          response: 'yes',
        })
      )
    }
    const ready = await TournamentManager.onGet(socket, { session: session.id })
    assertResponse(ready)
    assert(ready.details?.previewKey)
    expect(ready.details.groups.map(group => group.id)).toEqual(
      draft.details.groups.map(group => group.id)
    )
    expect(ready.details.matches).toHaveLength(5)
    expect(ready.details.notReadyReason).toBeNull()
    expect(ready.details.workloadSummary).toMatchObject({
      matches: 5,
      minMatches: 2,
      maxMatches: 3,
    })
    expect(
      db
        .select()
        .from(tournamentMatches)
        .where(eq(tournamentMatches.tournament, ready.details.id))
        .all()
    ).toEqual([])
    const staleStart = {
      session: session.id,
      previewKey: draft.details.previewKey,
      config: ready.details.config,
      configKey: ready.details.configKey,
    }
    expect(await TournamentManager.onStart(socket, staleStart)).toMatchObject({
      success: false,
    })
    assertResponse(
      await TournamentManager.onStart(socket, {
        session: session.id,
        previewKey: ready.details.previewKey,
      })
    )
    expect(TournamentSource.loadTournament(session.id)?.fixtures).toHaveLength(
      5
    )
  }
)

test.serial(
  'Persistence restores stages, retains imported row IDs and preserves results on deletion',
  async () => {
    const cup = await CreateTournament({
      config: {
        groupsCount: 1,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 2,
      users: Array.from(
        { length: 4 },
        () => `persist-refactor-${Bun.randomUUIDv7()}`
      ),
    })
    const state = TournamentSource.loadTournament(cup.session.id)
    assert(state)
    const stage = db
      .select()
      .from(tournamentStages)
      .where(
        and(
          eq(tournamentStages.tournament, state.id),
          eq(tournamentStages.stage, 'group')
        )
      )
      .get()
    const slot = db
      .select()
      .from(tournamentMatchSlots)
      .where(eq(tournamentMatchSlots.tournamentMatch, state.fixtures[0].id))
      .get()
    assert(stage && slot)
    db.update(tournamentStages)
      .set({ id: `imported-${stage.id}` })
      .where(eq(tournamentStages.id, stage.id))
      .run()
    db.update(tournamentMatchSlots)
      .set({ id: `imported-${slot.id}` })
      .where(eq(tournamentMatchSlots.id, slot.id))
      .run()
    const { group, ...stageTracks } = state.config.stageTracks
    assert(group)
    TournamentSource.transaction(() =>
      TournamentSource.saveConfig(
        state.id,
        { ...state.config, stageTracks },
        state
      )
    )
    const row = TournamentSource.findActiveTournament(cup.session.id)
    assert(row)
    expect(TournamentSource.loadConfig(row).stageTracks.group).toBeUndefined()
    TournamentSource.transaction(() => TournamentSource.saveTournament(state))
    expect(TournamentSource.loadTournament(cup.session.id)).toEqual(state)
    expect(
      db
        .select()
        .from(tournamentStages)
        .where(eq(tournamentStages.id, `imported-${stage.id}`))
        .get()
    ).toMatchObject({ deletedAt: null, tracks: group })
    expect(
      db
        .select()
        .from(tournamentMatchSlots)
        .where(eq(tournamentMatchSlots.id, `imported-${slot.id}`))
        .get()
    ).toMatchObject({ deletedAt: null, slotHolderId: slot.slotHolderId })
    const awarded = state.fixtures[0].match
    awarded.status = 'cancelled'
    awarded.winner = awarded.user1
    TournamentSource.transaction(() => TournamentSource.saveTournament(state))
    assertResponse(
      await TournamentManager.onDelete(cup.socket, {
        session: cup.session.id,
        deleteRelatedResults: false,
      })
    )
    expect(TournamentSource.loadTournament(cup.session.id)).toBeNull()
    expect(
      db.select().from(matches).where(eq(matches.id, awarded.id)).get()
    ).toMatchObject({
      status: 'completed',
      winner: awarded.user1,
      deletedAt: null,
    })
    expect(
      db
        .select()
        .from(tournamentMatchSlots)
        .where(eq(tournamentMatchSlots.id, `imported-${slot.id}`))
        .get()?.deletedAt
    ).toBeInstanceOf(Date)
    const recreated = await TournamentManager.onCreate(cup.socket, {
      session: cup.session.id,
    })
    assertResponse(recreated)
    assert(recreated.details?.configKey)
    const configured = await TournamentManager.onUpdate(cup.socket, {
      config: state.config,
      configKey: recreated.details.configKey,
    })
    assertResponse(configured)
    assert(configured.details?.previewKey)
    const restarted = await TournamentManager.onStart(cup.socket, {
      session: cup.session.id,
      previewKey: configured.details.previewKey,
    })
    assertResponse(restarted)
    assert(restarted.details)
    expect(restarted.details.id).not.toBe(state.id)
    expect(
      restarted.details.groups.some(group =>
        state.groups.some(previous => previous.id === group.id)
      )
    ).toBe(false)
    expect(
      restarted.details.matches.some(match =>
        state.fixtures.some(previous => previous.id === match.id)
      )
    ).toBe(false)
    expect(
      db.select().from(matches).where(eq(matches.id, awarded.id)).get()
    ).toMatchObject({
      status: 'completed',
      winner: awarded.user1,
      deletedAt: null,
    })
  }
)

test.serial(
  'Tournament source rolls back failed multi-write operations',
  async () => {
    const cup = await CreateTournament({
      config: {
        groupsCount: 1,
        advancementCount: 2,
        eliminationType: 'single',
      },
      tracks: 1,
      users: Array.from({ length: 4 }, () => `atomic-${Bun.randomUUIDv7()}`),
    })
    const state = TournamentSource.loadTournament(cup.session.id)
    assert(state)
    state.fixtures[0].match.status = 'cancelled'
    state.fixtures[0].match.winner = state.fixtures[0].match.user1
    TournamentSource.saveTournament(state)
    TournamentSource.reconcileLaps(state, new Map([[cup.players[0].id, true]]))
    const before = TournamentSource.loadTournament(cup.session.id)
    assert(before)

    db.run(sql`CREATE TEMP TRIGGER reject_tournament_stage
    BEFORE INSERT ON tournament_stages
    BEGIN SELECT RAISE(ABORT, 'stage write failed'); END`)
    try {
      assert.throws(
        () =>
          TournamentSource.saveConfig(
            before.id,
            { ...before.config, advancementCount: 1 },
            before
          ),
        /stage write failed/
      )
      expect(TournamentSource.loadTournament(cup.session.id)).toEqual(before)
    } finally {
      db.run(sql`DROP TRIGGER reject_tournament_stage`)
    }

    const invalid = structuredClone(before)
    invalid.config.advancementCount = 1
    invalid.groups[0].name = 'Must roll back'
    invalid.participants[0].rating += 100
    invalid.fixtures[0].match.comment = 'Must roll back'
    invalid.fixtures[0].slot2.override = 'missing-atomic-user'
    const rejectSave = () => {
      assert.throws(
        () => TournamentSource.saveTournament(invalid),
        /FOREIGN KEY/
      )
      expect(TournamentSource.loadTournament(cup.session.id)).toEqual(before)
    }
    rejectSave()
    TournamentSource.transaction(() => {
      rejectSave()
      TournamentSource.renameGroup(
        before.id,
        before.groups[0].id,
        'Outer write'
      )
    })
    before.groups[0].name = 'Outer write'
    expect(TournamentSource.loadTournament(cup.session.id)).toEqual(before)

    assert.throws(
      () =>
        TournamentSource.reconcileLaps(
          before,
          new Map([
            [cup.players[1].id, true],
            ['missing-atomic-user', true],
          ])
        ),
      /FOREIGN KEY/
    )
    expect(TournamentSource.loadTournament(cup.session.id)).toEqual(before)

    db.run(sql`CREATE TEMP TRIGGER reject_tournament_removal
    BEFORE UPDATE ON tournaments WHEN NEW.deleted_at IS NOT NULL
    BEGIN SELECT RAISE(ABORT, 'tournament removal failed'); END`)
    try {
      for (const deleteMatches of [true, false]) {
        assert.throws(
          () =>
            TournamentSource.removeTournament(cup.session.id, {
              deleteMatches,
            }),
          /tournament removal failed/
        )
        expect(TournamentSource.loadTournament(cup.session.id)).toEqual(before)
      }
    } finally {
      db.run(sql`DROP TRIGGER reject_tournament_removal`)
    }
  }
)

test('Reconciles a started tournament after merging one of its players', async () => {
  const tournament = await CreateTournament({
    config: { groupsCount: 1, advancementCount: 2, eliminationType: 'single' },
    tracks: 1,
    users: ['merge-cup-1', 'merge-cup-2', 'merge-cup-3', 'merge-cup-4'],
  })
  const kept = createUser('merge-cup-kept', 'user', 'merge-cup-kept')
  await UserManager.onMergeUsers(tournament.socket, {
    type: 'MergeUsersRequest',
    source: kept.id,
    target: 'merge-cup-4',
  }).then(assertResponse)

  TournamentManager.reconcileAll()

  const standings = (await tournament.getState()).groups.flatMap(group =>
    group.standings.map(row => row.user)
  )
  expect(standings.toSorted()).toEqual([
    'merge-cup-1',
    'merge-cup-2',
    'merge-cup-3',
    'merge-cup-kept',
  ])
})

test('Bracket keeps the top two seeds and group rivals apart', async () => {
  // Arrange
  const players = Array.from({ length: 16 }, (_, index) =>
    createUser(`seed-${index}`, index === 0 ? 'admin' : 'user', `seed-${index}`)
  )
  const socket = await login(players[0])
  const [track] = createTracks(1)
  const session = await createSession(
    socket,
    await createRsvps({ yes: players.length, no: 0, maybe: 0 }, players)
  )
  const draft = await TournamentManager.onCreate(socket, {
    session: session.id,
  })
  assertResponse(draft)
  let configKey = draft.details?.configKey

  for (const [groupsCount, advancementCount] of [
    [2, 2],
    [1, 8],
    [2, 4],
    [4, 2],
    [8, 1],
    [1, 16],
    [2, 8],
    [4, 4],
    [8, 2],
  ]) {
    // Act
    assert(configKey)
    const saved = await TournamentManager.onUpdate(socket, {
      config: {
        session: session.id,
        owner: players[0].id,
        previewVisibility: 'visible',
        groupsCount,
        advancementCount,
        eliminationType: 'single',
        stageTracks: {},
        tieBreakerTrack: track.id,
      },
      configKey,
    })
    assertResponse(saved)
    assert(saved.details)
    configKey = saved.details.configKey

    // Assert
    const { groups, matches } = saved.details
    const size = groupsCount * advancementCount
    const seats = matches
      .filter(match => match.stage === upperStage(size))
      .flatMap(match => [match.tournament?.slot1, match.tournament?.slot2])
    const seatsByGroup = groups.map(group =>
      Array.from({ length: advancementCount }, (_, index) =>
        seats.indexOf(loc.no.tournament.groupSlot(index + 1, group.code))
      )
    )
    const half = (seat: number) => Math.floor(seat / (size / 2))
    const [first, second] =
      groupsCount === 1
        ? seatsByGroup[0]
        : seatsByGroup.map(groupSeats => groupSeats[0])
    const label = `${groupsCount} groups, ${advancementCount} advancing`
    expect(
      seatsByGroup.flat().toSorted((a, b) => a - b),
      label
    ).toEqual(Array.from({ length: size }, (_, index) => index))
    expect(half(first), label).not.toBe(half(second))
    for (const groupSeats of seatsByGroup) {
      const sections = groupSeats.map(seat => Math.floor(seat / groupsCount))
      expect(new Set(sections).size, label).toBe(advancementCount)
      if (advancementCount > 1)
        expect(half(groupSeats[0]), label).not.toBe(half(groupSeats[1]))
    }
  }
})

describe('Tournament schedule', () => {
  const MINUTE = 60_000
  const RACE = 70_000
  const LONG_RACE = 170_000
  const USUAL_GAP = 108_000

  async function prepareSchedule(
    prefix: string,
    playerCount = 8,
    format: Partial<TournamentConfig> = {}
  ) {
    const players = Array.from({ length: playerCount }, (_, index) =>
      createUser(`${prefix}-${index}`, index === 0 ? 'admin' : 'user')
    )
    const socket = await login(players[0])
    const [short, long] = createTracks(2)
    db.insert(timeEntries)
      .values([
        { user: players[0].id, track: short.id, duration: 50_000 },
        { user: players[1].id, track: short.id, duration: RACE - 10_000 },
        { user: players[2].id, track: short.id, duration: RACE + 10_000 },
        { user: players[3].id, track: short.id, duration: 300_000 },
        { user: players[0].id, track: long.id, duration: LONG_RACE },
      ])
      .run()
    const session = (
      await createSession(
        socket,
        await createRsvps({ yes: players.length, no: 0, maybe: 0 }, players)
      )
    ).id
    const draft = await TournamentManager.onCreate(socket, { session })
    assertResponse(draft)
    assert(draft.details?.configKey)
    const config = { ...draft.details.config, ...format }
    await TournamentManager.onUpdate(socket, {
      config: {
        ...config,
        stageTracks: Object.fromEntries(
          getTournamentStages(config, playerCount).map(stage => [
            stage,
            [stage === 'group' ? short.id : long.id],
          ])
        ),
        tieBreakerTrack: long.id,
      },
      configKey: draft.details.configKey,
    }).then(assertResponse)

    async function setSession(
      updates: Partial<Pick<Session, 'date' | 'status'>>
    ) {
      await SessionManager.onEditSession(socket, {
        type: 'EditSessionRequest',
        id: session,
        ...updates,
      }).then(assertResponse)
    }
    async function getDetails(): Promise<TournamentDetails> {
      const response = await TournamentManager.onGet(socket, { session })
      assertResponse(response)
      assert(response.details)
      return response.details
    }
    async function start() {
      const { previewKey } = await getDetails()
      assert(previewKey)
      await TournamentManager.onStart(socket, { session, previewKey }).then(
        assertResponse
      )
    }
    async function complete(match: Match) {
      await MatchManager.onEditMatch(socket, {
        type: 'EditMatchRequest',
        id: match.id,
        status: 'completed',
        winner: [match.user1, match.user2].toSorted()[0],
      }).then(assertResponse)
    }
    async function getStarts() {
      const { matches, schedule } = await getDetails()
      assert(schedule)
      return matches.map(match => schedule.startsAt[match.id] ?? 0)
    }
    return {
      socket,
      session,
      setSession,
      getDetails,
      start,
      complete,
      getStarts,
    }
  }

  test.serial(
    'A draft chains lap times and usual gaps that grow after 35 matches',
    async () => {
      const { setSession, getDetails, getStarts } = await prepareSchedule(
        'schedule-draft',
        12
      )
      const date = Date.now() + 60 * MINUTE
      await setSession({ date: new Date(date) })

      const { schedule } = await getDetails()
      const starts = await getStarts()
      const gapBefore = (position: number) =>
        starts[position - 1] - starts[position - 2] - RACE
      expect(starts).toHaveLength(67)
      expect(starts[0]).toBe(date)
      expect([2, 35, 45, 55, 67].map(gapBefore)).toEqual([
        USUAL_GAP,
        USUAL_GAP,
        156_000,
        204_000,
        204_000,
      ])
      expect(schedule).toMatchObject({
        lateAfter: date,
        endsAt: starts[starts.length - 1] + LONG_RACE,
        pace: null,
      })
    }
  )

  test.serial(
    'Results set the pace, breaks are left out, and a pinned match goes first',
    async () => {
      const {
        socket,
        session,
        setSession,
        getDetails,
        start,
        complete,
        getStarts,
      } = await prepareSchedule('schedule-live')
      await setSession({ date: new Date() })
      const draft = await getDetails()
      await start()

      let at = Date.now()
      const play = async (match: Match, gap: number) => {
        await complete(match)
        at += gap + RACE
        db.update(matches)
          .set({ updatedAt: new Date(at) })
          .where(eq(matches.id, match.id))
          .run()
      }
      const gaps = [0, 2, 2, 25, 2, 2]
      for (const [index, gap] of gaps.entries())
        await play(draft.matches[index], gap * MINUTE)
      expect((await getDetails()).schedule?.pace).toBeNull()

      await play(draft.matches[gaps.length], 2 * MINUTE)
      const played = gaps.length + 1
      expect((await getDetails()).schedule?.pace).toEqual({
        gap: 2 * MINUTE,
        usual: USUAL_GAP,
      })
      const pacedGap = (USUAL_GAP + 2 * MINUTE) / 2
      const starts = await getStarts()
      expect(starts.slice(0, played)).toEqual(gaps.concat(0).map(() => 0))
      expect(starts[played]).toBeCloseTo(at + pacedGap)
      expect(starts[played + 1]).toBeCloseTo(at + 2 * pacedGap + RACE)
      const gapBefore = (index: number) =>
        starts[index] - starts[index - 1] - RACE
      expect(gapBefore(played + 14)).toBeCloseTo(pacedGap)
      expect(gapBefore(played + 15)).toBeCloseTo(USUAL_GAP)

      broadcastTournaments.mockClear()
      await ActiveEntryManager.onSetActiveEntry(socket, {
        type: 'SetActiveEntryRequest',
        session,
        entry: { kind: 'match', id: draft.matches[played + 2].id },
      }).then(assertResponse)
      expect(broadcastTournaments).toHaveBeenCalledTimes(1)
      const pinned = await getStarts()
      expect(pinned[played + 2]).toBe(starts[played])
      expect(pinned[played]).toBe(starts[played + 1])
    }
  )

  test.serial(
    'Matches with an undecided player are timed in the order they are played',
    async () => {
      const { session, setSession, getDetails, start, complete } =
        await prepareSchedule('schedule-knockout', 8, {
          groupsCount: 4,
          advancementCount: 2,
          eliminationType: 'double',
        })
      await setSession({ date: new Date() })
      await start()

      const played: string[] = []
      const forecasts: string[][] = []
      let details = await getDetails()
      while (details.schedule) {
        forecasts.push(Object.keys(details.schedule.startsAt))
        const { now } = getSessionQueue(session, details.matches, [], details)
        const match = details.matches.find(({ id }) => id === now?.entry.id)
        assert(match)
        await complete(match)
        played.push(match.id)
        details = await getDetails()
      }
      expect(played).toHaveLength(18)
      expect(forecasts).toEqual(played.map((_, index) => played.slice(index)))
    }
  )

  test.serial('Past, undated and cancelled sessions have none', async () => {
    const { setSession, getDetails } = await prepareSchedule('schedule-none')
    const states: Partial<Pick<Session, 'date' | 'status'>>[] = [
      { date: new Date(0) },
      { date: null, status: 'tentative' },
      { date: new Date(Date.now() + 60 * MINUTE), status: 'cancelled' },
    ]
    for (const state of states) {
      await setSession(state)
      expect((await getDetails()).schedule).toBeNull()
    }
  })

  test('Close starts count down, later ones show the time', () => {
    const now = Date.UTC(2027, 0, 16, 19, 1)
    const format = (minutes: number) =>
      formatEstimatedStart(now + minutes * MINUTE, now)
    expect([-3, 0.4, 1, 15, 16, 18].map(format)).toEqual([
      'nå',
      'nå',
      'om 1 min',
      'om 15 min',
      '20:17',
      '20:19',
    ])
  })
})
