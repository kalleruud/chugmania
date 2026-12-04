import loc from '@common/locale/locales'
import type { CreateMatch, Match } from '@common/models/match'
import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import WebhookSource from '../backend/database/sources/webhook.source'
import MatchManager from '../backend/src/managers/match.manager'
import { toMatchOdds } from '../backend/src/managers/rating.calculator'
import { broadcast, type TypedSocket } from '../backend/src/server'
import { assertResponse, createSession, createUser, login } from './utils'

async function createMatch(
  socket: TypedSocket,
  session: string,
  fields: Partial<CreateMatch>
): Promise<Match> {
  const existing = new Set(MatchManager.getAllBySession(session).map(m => m.id))
  assertResponse(
    await MatchManager.onCreateMatch(socket, {
      type: 'CreateMatchRequest',
      session,
      ...fields,
    })
  )
  const match = MatchManager.getAllBySession(session).find(
    m => !existing.has(m.id)
  )
  assert(match)
  return match
}

function createCapture(session: string): string {
  const id = randomUUID()
  WebhookSource.createCapture({
    id,
    gameId: id,
    session,
    totalPlayers: 2,
    sourceGame: 'turbo',
    pluginName: 'TM Webhooks',
    pluginVersion: '1.0.0',
  })
  return id
}

async function getMatch(id: string): Promise<Match> {
  const match = (await MatchManager.getAllMatches()).find(m => m.id === id)
  assert(match)
  return match
}

function swap(socket: TypedSocket, id: string) {
  return MatchManager.onSwapMatchSeats(socket, {
    type: 'SwapMatchSeatsRequest',
    id,
  })
}

describe('Swap match seats', () => {
  const left = createUser('seat-left')
  const right = createUser('seat-right')

  test('swaps the players of a planned match', async () => {
    // Arrange
    const moderator = await login(createUser('seat-mod', 'moderator'))
    const session = (await createSession(moderator, [])).id
    const match = await createMatch(moderator, session, {
      user1: left.id,
      user2: right.id,
      status: 'planned',
    })

    // Act
    assertResponse(await swap(moderator, match.id))

    // Assert
    expect(await getMatch(match.id)).toMatchObject({
      user1: right.id,
      user2: left.id,
      status: 'planned',
      winner: null,
    })
  })

  test('keeps a manually chosen winner', async () => {
    // Arrange
    const moderator = await login(createUser('seat-manual-mod', 'moderator'))
    const session = (await createSession(moderator, [])).id
    const match = await createMatch(moderator, session, {
      user1: left.id,
      user2: right.id,
      status: 'completed',
      winner: left.id,
    })

    // Act
    assertResponse(await swap(moderator, match.id))

    // Assert
    expect(await getMatch(match.id)).toMatchObject({
      user1: right.id,
      user2: left.id,
      winner: left.id,
    })
  })

  test('credits captured seat times to the players who sat there', async () => {
    // Arrange
    const moderator = await login(createUser('seat-capture-mod', 'moderator'))
    const session = (await createSession(moderator, [])).id
    const match = await createMatch(moderator, session, {
      user1: left.id,
      user2: right.id,
      status: 'completed',
      winner: left.id,
      duration: 41000,
      webhookCapture: createCapture(session),
      user1DurationMs: 41000,
      user2DurationMs: 43000,
      user1ChugDurationMs: 2100,
      user2ChugDurationMs: 2500,
    })

    // Act
    assertResponse(await swap(moderator, match.id))

    // Assert
    expect(await getMatch(match.id)).toMatchObject({
      user1: right.id,
      user2: left.id,
      winner: right.id,
      duration: 41000,
      user1DurationMs: 41000,
      user2DurationMs: 43000,
      user1ChugDurationMs: 2100,
      user2ChugDurationMs: 2500,
    })
  })

  test('rejects players, missing seats, and deleted matches', async () => {
    // Arrange
    const moderator = await login(createUser('seat-reject-mod', 'moderator'))
    const player = await login(createUser('seat-reject-player'))
    const session = (await createSession(moderator, [])).id
    const full = await createMatch(moderator, session, {
      user1: left.id,
      user2: right.id,
    })
    const half = await createMatch(moderator, session, { user1: left.id })
    const deleted = await createMatch(moderator, session, {
      user1: left.id,
      user2: right.id,
    })
    assertResponse(
      await MatchManager.onDeleteMatch(moderator, {
        type: 'DeleteMatchRequest',
        id: deleted.id,
      })
    )

    // Act & Assert
    await assert.rejects(swap(player, full.id))
    await assert.rejects(swap(moderator, half.id), {
      message: loc.no.match.error.swap_players,
    })
    await assert.rejects(swap(moderator, deleted.id))
    expect(await getMatch(full.id)).toMatchObject({
      user1: left.id,
      user2: right.id,
    })
  })
})

describe('Match odds', () => {
  test('converts win chances to two-decimal odds with a cheaper favourite', () => {
    expect(toMatchOdds(0.5)).toEqual({ user1: 2, user2: 2 })
    expect(toMatchOdds(0.75)).toEqual({ user1: 1.33, user2: 4 })
    expect(toMatchOdds(0.501)).toEqual({ user1: 2, user2: 2.01 })
    expect(toMatchOdds(0.499)).toEqual({ user1: 2.01, user2: 2 })
  })

  test('gives new players even odds and undecided seats none', async () => {
    // Arrange
    const moderator = await login(createUser('odds-new-mod', 'moderator'))
    const first = createUser('odds-new-first')
    const second = createUser('odds-new-second')
    const session = (await createSession(moderator, [])).id

    // Act
    const full = await createMatch(moderator, session, {
      user1: first.id,
      user2: second.id,
    })
    const half = await createMatch(moderator, session, { user1: first.id })

    // Assert
    expect((await getMatch(full.id)).odds).toEqual({ user1: 2, user2: 2 })
    expect((await getMatch(half.id)).odds).toBeNull()
  })

  test('favours the winner and broadcasts the new odds', async () => {
    // Arrange
    const moderator = await login(createUser('odds-win-mod', 'moderator'))
    const winner = createUser('odds-win-winner')
    const loser = createUser('odds-win-loser')
    const session = (await createSession(moderator, [])).id
    const planned = await createMatch(moderator, session, {
      user1: loser.id,
      user2: winner.id,
      status: 'planned',
    })

    // Act
    await createMatch(moderator, session, {
      user1: winner.id,
      user2: loser.id,
      status: 'completed',
      winner: winner.id,
    })

    // Assert
    const odds = (await getMatch(planned.id)).odds
    assert(odds)
    expect(odds.user2).toBeLessThan(2)
    expect(odds.user1).toBeGreaterThan(2)
    expect(broadcast).toHaveBeenCalledWith(
      'all_matches',
      expect.arrayContaining([
        expect.objectContaining({ id: planned.id, odds }),
      ])
    )
  })

  test('caps lopsided odds at 1.01 and 100.00', async () => {
    // Arrange
    const moderator = await login(createUser('odds-gap-mod', 'moderator'))
    const strong = createUser('odds-gap-strong')
    const weak = createUser('odds-gap-weak')
    const session = (await createSession(moderator, [])).id
    const planned = await createMatch(moderator, session, {
      user1: strong.id,
      user2: weak.id,
      status: 'planned',
    })

    // Act
    for (let i = 0; i < 30; i++)
      await createMatch(moderator, session, {
        user1: strong.id,
        user2: weak.id,
        status: 'completed',
        winner: strong.id,
      })

    // Assert
    expect((await getMatch(planned.id)).odds).toEqual({
      user1: 1.01,
      user2: 100,
    })
  })
})
