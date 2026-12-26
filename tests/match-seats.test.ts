import loc from '@common/locale/locales'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import MatchManager from '../backend/src/managers/match.manager'
import { latest } from './setup'
import * as api from './utils'

test('seat swaps preserve manual results and require two players', async () => {
  const mod = await api.loginAs('seat-mod', 'moderator')
  const left = await api.createUser('seat-left')
  const user1 = left.id
  const user2 = (await api.createUser('seat-right')).id
  const session = await api.createSession(mod)
  const { id } = await api.createMatch(mod, session, {
    user1,
    user2,
    user1DurationMs: 32123,
    user2ChugDurationMs: 6789,
    winner: user1,
    status: 'completed',
  })
  await assert.rejects(api.swapSeats(await api.login(left), id), api.denied)
  await api.swapSeats(mod, id)
  expect(latest('all_matches').find(m => m.id === id)).toMatchObject({
    user1: user2,
    user2: user1,
    user1DurationMs: null,
    user2DurationMs: 32123,
    user1ChugDurationMs: 6789,
    user2ChugDurationMs: null,
    winner: user1,
  })
  await MatchManager.onDeleteMatch(mod, {
    type: 'DeleteMatchRequest',
    id,
  }).then(api.assertResponse)
  await assert.rejects(api.swapSeats(mod, id), {
    message: loc.no.error.messages.not_in_db(id),
  })
  const solo = await api.createMatch(mod, session, { user1 })
  await assert.rejects(api.swapSeats(mod, solo.id), {
    message: loc.no.match.error.swap_players,
  })
})
