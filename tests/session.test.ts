import loc from '@common/locale/locales'
import type { CreateSession } from '@common/models/session'
import { getDrivingDuration } from '@common/models/timeEntry'
import { getBests, getChugBest, getLapBest } from '@common/utils/bests'
import {
  formatRelativeTime,
  getSessionDate,
  isOngoing,
  isUpcoming,
} from '@common/utils/date'
import {
  durationToInputList,
  formatTime,
  inputListToMs,
} from '@common/utils/time'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import SessionManager from '../backend/src/managers/session.manager'
import { type TypedSocket } from '../backend/src/server'
import { broadcast, latest } from './setup'
import * as api from './utils'

const pollErrors = loc.no.session.datePoll
const invalidPoll = { message: pollErrors.invalidPoll }
const pendingPoll = { message: pollErrors.pendingError }

test('undated sessions must be tentative, preserve markdown and show how far away a new date is', async () => {
  setSystemTime(new Date('2030-06-12T12:00+02:00'))
  const owner = await api.adminSocket()
  const id = Bun.randomUUIDv7()
  const description = '# Cup\n\n- [ ] **Race** <b>raw</b>\n'
  const create = (status: 'confirmed' | 'tentative') =>
    SessionManager.onCreateSession(owner, {
      type: 'CreateSessionRequest',
      id,
      name: 'Cup',
      status,
      description,
    })
  await assert.rejects(create('confirmed'), invalidPoll)
  await create('tentative').then(api.assertResponse)
  function check(description: string) {
    const session = latest('all_sessions').find(row => row.id === id)
    expect(session).toMatchObject({
      date: null,
      status: 'tentative',
      description,
    })
  }
  check(description)
  const message = loc.no.error.messages.invalid_request('EditSessionRequest')
  const calls = broadcast.mock.calls.length
  await assert.rejects(api.editSession(owner, { id, date: 'invalid' }), {
    message,
  })
  await assert.rejects(
    api.editSession(owner, { id, status: 'oops' as never }),
    { message }
  )
  expect(broadcast.mock.calls.length).toBe(calls)
  const edited = '> Moved\n\n~~18~~ 19\n'
  await api.editSession(owner, { id, description: edited })
  check(edited)
  for (const [date, distance] of [
    ['2030-06-12T12:45', 'om 45 minutter'],
    ['2030-06-13T00:30', 'i morgen'],
    ['2030-06-14T18:00', 'på fredag'],
    ['2030-06-18T18:00', 'neste tirsdag'],
    ['2030-05-08T18:00', 'for 1 måned og 4 dager siden'],
  ]) {
    await api.editSession(owner, {
      id,
      date: new Date(date + '+02:00').toISOString(),
    })
    const session = latest('all_sessions').find(row => row.id === id)
    assert(session)
    expect(formatRelativeTime(getSessionDate(session))).toBe(distance)
  }
})

test('RSVP permissions apply before a poll, then votes determine signups until removed', async () => {
  setSystemTime(new Date('2030-01-01'))
  const owner = await api.loginAs('poll-owner', 'moderator')
  const alice = await api.createUser('poll-alice')
  const bob = await api.createUser('poll-bob')
  const player = await api.login(alice)
  const id = await api.createSession(owner, [bob])
  const dates = [Date.UTC(2030, 0, 7), Date.UTC(2030, 0, 8)]
  const edit = (fields: Partial<CreateSession>, socket = owner) =>
    api.editSession(socket, { id, ...fields })
  const remove = (socket: TypedSocket, id: string) =>
    SessionManager.onDeleteSessionSignup(socket, {
      type: 'DeleteSessionSignupRequest',
      id,
    })
  const open = { date: null, dateOptions: dates, dateVotingClosed: false }
  function read() {
    const session = latest('all_sessions').find(row => row.id === id)
    assert(session)

    return session
  }
  await assert.rejects(api.rsvp(owner, id, bob.id, 'oops' as never), {
    message: loc.no.error.messages.invalid_request('RsvpSessionRequest'),
  })
  await assert.rejects(api.rsvp(player, id, bob.id), api.denied)
  await assert.rejects(api.rsvp(player, id, alice.id), {
    message: loc.no.session.errorMessages.no_edit_historical,
  })
  await assert.rejects(edit(open), invalidPoll)
  await assert.rejects(
    edit({ ...open, status: 'tentative' }, player),
    api.denied
  )
  await edit({ ...open, status: 'tentative' })
  await assert.rejects(edit({ status: 'confirmed' }), invalidPoll)
  await assert.rejects(api.rsvp(owner, id, alice.id), pendingPoll)
  await api.vote(player, id, dates)
  await api.vote(player, id, [dates[0]])
  await api.vote(await api.login(bob), id, [dates[1]])
  await assert.rejects(api.vote(player, id, [0]), {
    message: loc.no.error.messages.invalid_request('VoteSessionDateRequest'),
  })
  const poll = read()
  expect(poll.dateVotes.find(v => v.user.id === alice.id)?.dates).toEqual([
    dates[0],
  ])
  expect(poll.signups.map(row => row.response)).toEqual(['maybe', 'maybe'])
  const signup = poll.signups.find(row => row.user.id === alice.id)
  assert(signup)
  await assert.rejects(remove(owner, signup.id), pendingPoll)
  const close = () => edit({ date: new Date(dates[1]), status: 'confirmed' })
  await close()
  await assert.rejects(api.vote(player, id, dates), {
    message: pollErrors.closedError,
  })
  const closed = read()
  expect(closed.dateVotingClosed).toBe(true)
  expect(closed.signups.find(s => s.user.id === alice.id)?.response).toBe('no')
  expect(closed.signups.find(s => s.user.id === bob.id)?.response).toBe('yes')
  await assert.rejects(remove(player, signup.id), api.denied)
  await remove(owner, signup.id).then(api.assertResponse)
  expect(read().signups.map(s => s.user.id)).toEqual([bob.id])
  await assert.rejects(remove(owner, signup.id), {
    message: loc.no.error.messages.not_in_db(signup.id),
  })
  await edit({ ...open, status: 'tentative' })
  expect(read().dateVotes).toEqual(poll.dateVotes)
  await close()
  expect(read().signups.map(s => s.user.id)).toEqual([bob.id])

  const active = Bun.randomUUIDv7()
  await api.importRows('sessionSignups', [
    { id: active, session: id, user: alice.id, response: 'no' },
  ])
  await api.rsvp(player, id, alice.id)
  expect(read().signups.filter(s => s.user.id === alice.id)).toMatchObject([
    { id: active, response: 'yes' },
  ])

  const admin = await api.adminSocket()
  await api.deleteUser(admin, alice.id)
  await edit({ name: 'Without Alice' })
  const { signups, dateVotes } = read()
  expect([...signups, ...dateVotes].map(row => row.user.id)).toEqual([
    bob.id,
    bob.id,
  ])
  await SessionManager.onDeleteSession(owner, {
    type: 'DeleteSessionRequest',
    id,
  }).then(api.assertResponse)
  expect(latest('all_sessions').map(row => row.id)).not.toContain(id)
})

test('a race night starts on time and highlights bests as laps are typed and corrected', async () => {
  const mod = await api.loginAs('night-mod', 'moderator')
  const alice = await api.createUser('night-alice')
  const bob = await api.createUser('night-bob')
  const [{ id: track }] = await api.createTracks()
  const start = Date.now()
  setSystemTime(start - 100)
  const id = await api.createSession(mod, [alice, bob], new Date(start))
  const session = () => {
    const row = latest('all_sessions').find(row => row.id === id)
    assert(row)
    return row
  }
  expect(isUpcoming(session())).toBe(true)
  setSystemTime(start)
  broadcast.mockClear()
  while (!broadcast.mock.calls.length) await Bun.sleep(10)
  expect(isOngoing(session())).toBe(true)

  const typed = (digits: string) => inputListToMs(digits.split(''))
  for (const [user, duration, chug] of [
    [alice, '0042123', '0005500'],
    [alice, '0045000', '0006000'],
    [bob, '0043000', '0004500'],
  ] satisfies [typeof alice, string, string][])
    await api.postLap(mod, {
      session: id,
      user: user.id,
      track,
      amount: 0.5,
      duration: typed(duration),
      chugDurationMs: typed(chug),
    })
  const first = latest('all_time_entries').find(l => l.user === alice.id)
  assert(first)
  const sent = broadcast.mock.calls.length
  await assert.rejects(
    api.editLap(mod, { id: first.id, duration: '42000' as never }),
    { message: loc.no.error.messages.invalid_request('EditTimeEntryRequest') }
  )
  expect(broadcast.mock.calls.length).toBe(sent)
  const highlights = () => {
    const laps = latest('all_time_entries')
    const bests = getBests(laps, latest('all_matches'))
    return laps.map(lap => [
      formatTime(getDrivingDuration(lap) ?? 0, true),
      getLapBest(bests, lap.user, lap.track, lap.duration, lap.status),
      getChugBest(bests, lap.user, lap.chugDurationMs, lap.status),
    ])
  }
  await api.createMatch(mod, id, {
    track,
    user1: alice.id,
    user2: bob.id,
    user1DurationMs: 50000,
    user2DurationMs: 42500,
    user1ChugDurationMs: 5500,
    winner: bob.id,
    status: 'completed',
  })
  expect(highlights()).toEqual([
    ['36.623', 'global', 'personal'],
    ['38.500', undefined, 'global'],
    ['39.000', undefined, undefined],
  ])
  const [lap] = latest('all_time_entries')
  const digits = durationToInputList(lap.duration)
  digits[3] = '4'
  await api.editLap(mod, { id: lap.id, duration: inputListToMs(digits) })
  expect(highlights()).toEqual([
    ['38.500', undefined, 'global'],
    ['38.623', 'personal', 'personal'],
    ['39.000', undefined, undefined],
  ])
})
