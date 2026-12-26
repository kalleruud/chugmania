import loc from '@common/locale/locales'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import MatchManager from '../backend/src/managers/match.manager'
import { broadcast, latest } from './setup'
import * as api from './utils'

test('seat swaps preserve manual winners and require two seats', async () => {
  const mod = await api.loginAs('seat-mod', 'moderator')
  const left = await api.createUser('seat-left')
  const user1 = left.id
  const user2 = (await api.createUser('seat-right')).id
  const session = await api.createSession(mod)
  broadcast.mockClear()
  const blank = MatchManager.onCreateMatch(mod, { type: 'CreateMatchRequest' })
  await assert.rejects(blank, {
    message: loc.no.error.messages.invalid_request('CreateMatchRequest'),
  })
  await assert.rejects(api.postLap(mod, {}))
  expect(broadcast).not.toHaveBeenCalled()
  const { id } = await api.createMatch(mod, session, {
    user1,
    user2,
    winner: user1,
    status: 'completed',
  })
  await assert.rejects(
    api.editMatch(mod, { id, status: 'incorrect' as never }),
    { message: loc.no.error.messages.invalid_request('EditMatchRequest') }
  )
  const edit = { id, comment: 'updated', webhookCapture: 'not_writable' }
  await api.editMatch(mod, edit)
  expect(latest('all_matches').find(row => row.id === id)).toMatchObject({
    comment: 'updated',
    webhookCapture: null,
  })
  await assert.rejects(api.swapSeats(await api.login(left), id), api.denied)
  await api.swapSeats(mod, id)
  expect(latest('all_matches').find(m => m.id === id)).toMatchObject({
    user1: user2,
    user2: user1,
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
