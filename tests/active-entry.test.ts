import loc from '@common/locale/locales'
import type { EntryRef } from '@common/models/activeEntry'
import { getSessionQueue } from '@common/utils/activeEntry'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { latest } from './setup'
import * as api from './utils'

test('a moderator can pin a planned entry until it is played', async () => {
  const mod = await api.loginAs('queue-mod', 'moderator')
  const player = await api.createUser('queue-player')
  const session = await api.createSession(mod)
  const pin = (entry: EntryRef | null, socket = mod) =>
    api.pinEntry(socket, session, entry)
  const queue = () =>
    getSessionQueue(
      session,
      latest('all_matches'),
      latest('all_time_entries'),
      undefined,
      latest('active_entry_overrides')[session]
    )
  const first = await api.createMatch(mod, session)
  const id = Bun.randomUUIDv7()
  await api.postLap(mod, { session, user: player.id, id, status: 'planned' })
  const entry: EntryRef = { kind: 'timeEntry', id }
  const invalid = { message: loc.no.activeEntry.error.notSelectable }
  await assert.rejects(pin(entry, await api.login(player)), api.denied)
  await assert.rejects(pin({ kind: 'match', id }), invalid)
  const other = await api.createMatch(mod, await api.createSession(mod))
  await assert.rejects(pin({ kind: 'match', id: other.id }), invalid)
  await pin(entry)
  expect(latest('active_entry_overrides')[session]).toEqual(entry)
  expect(queue().now).toMatchObject({
    source: 'override',
    entry: { id },
  })
  await api.editLap(mod, { id, duration: 12000 })
  await assert.rejects(pin(entry), invalid)
  expect(queue().now?.entry.id).toBe(first.id)
  await pin(null)
  expect(latest('active_entry_overrides')[session]).toBeUndefined()
})

test('the schedule follows the queue and includes optional laps only when pinned', async () => {
  const { socket, session, state, edit, round } = await api.cup(
    'queue-cup',
    12,
    {
      groupsCount: 4,
      advancementCount: 1,
    }
  )
  await api.editSession(socket, { id: session, date: new Date() })
  const standalone = await api.createMatch(socket, session)
  const group = state().groups[0].id
  const matches = round('group')
  const circle = [
    ...new Set(
      matches
        .filter(m => m.tournament?.groupId === group)
        .flatMap(m => [m.user1, m.user2])
    ),
  ]
  for (const { id, user1, user2, tournament } of matches) {
    assert(user1 && user2)
    let winner = [user1, user2].sort()[0]
    if (tournament?.groupId === group)
      winner =
        (circle.indexOf(user1) + 1) % circle.length === circle.indexOf(user2)
          ? user1
          : user2
    await edit(id, { winner, status: 'completed' })
  }
  const { now, next } = getSessionQueue(session, [standalone], [], state())
  expect(now?.kind).toBe('match')
  expect(next.at(-1)?.entry.id).toBe(standalone.id)
  const optional = state()
    .tieBreakers.filter(l => !l.required)
    .map(l => l.id)
  assert(optional.length && state().tieBreakers.some(l => l.required))
  const scheduled = [now, ...next]
    .flatMap(q => q?.entry.id ?? [])
    .filter(id => id !== standalone.id && !optional.includes(id))
  const order = async () =>
    Object.keys((await api.getCup(socket, session)).schedule?.startsAt ?? {})
  expect((await order()).slice(0, scheduled.length)).toEqual(scheduled)
  expect((await order()).filter(id => optional.includes(id))).toEqual([])
  await api.pinEntry(socket, session, { kind: 'timeEntry', id: optional[0] })
  expect((await order()).slice(0, 2)).toEqual([optional[0], scheduled[0]])
}, 30000)
