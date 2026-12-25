import { expect, test } from 'bun:test'
import { broadcast, latest } from './setup'
import * as api from './utils'

const held = (user: string) =>
  latest('all_achievements')
    .earned.filter(a => a.user === user)
    .map(a => a.type)

test('Chugger unlocks once at twenty results and transfers on merge', async () => {
  const player = await api.createUser('ach-driver')
  const socket = await api.login(player)
  const user = player.id
  const [{ id: track }] = await api.createTracks()
  await api.importRows(
    'timeEntries',
    Array.from({ length: 20 }, (_, i) => ({
      user,
      track,
      duration: 60000,
      status: i === 19 ? 'draft' : 'completed',
    }))
  )
  await api.postLap(socket, { user, track, duration: null })
  expect(held(user)).toEqual(['noob'])
  broadcast.mockClear()
  await api.postLap(socket, { user, track, duration: 59000 })
  const unlocks = () =>
    broadcast.mock.calls.filter(([key]) => key === 'achievement_unlocked')
  expect(unlocks()).toEqual([
    [
      'achievement_unlocked',
      [expect.objectContaining({ user, type: 'chugger' })],
    ],
  ])
  expect(held(user)).toContain('chugger')
  await api.postLap(socket, { user, track, duration: 58000 })
  expect(unlocks()).toHaveLength(1)
  const kept = await api.createUser('ach-kept')
  await api.mergeUsers(await api.adminSocket(), kept.id, user)
  expect(held(kept.id)).toContain('chugger')
  expect(held(user)).toEqual([])
})

test('podium awards follow the eleven-finisher cutoff, deletion and restoration', async () => {
  const admin = await api.adminSocket()
  const players = (
    await api.createUsers(Array.from({ length: 11 }, (_, i) => `ach-${i}`))
  ).map(u => u.id)
  const tracks = await api.createTracks(3)
  const track = tracks[0].id
  await api.importRows(
    'timeEntries',
    tracks.flatMap(({ id }) =>
      players
        .slice(0, id === track ? 10 : 11)
        .map((user, i) => ({ user, track: id, duration: 10000 + i }))
    )
  )
  await api.postLap(admin, { user: players[0], track, duration: 30000 })
  await api.postLap(admin, { user: players[10], track, duration: null })
  const leader = () => held(players[0])
  expect(leader()).toContain('charles_lechug')
  expect(leader()).not.toContain('chug_norris')
  await api.postLap(admin, { user: players[10], track, duration: 50000 })
  const { stats } = latest('all_achievements')
  const podium = (key: 'top1' | 'top3' | 'top5') =>
    players.filter(id => stats[id]?.[key] === 3)
  expect(podium('top1')).toEqual(players.slice(0, 1))
  expect(podium('top3')).toEqual(players.slice(0, 3))
  expect(podium('top5')).toEqual(players.slice(0, 5))
  const awards = leader()
  expect(awards).toContain('kimi_chugonelli')
  expect(awards).toContain('charles_lechug')
  expect(awards).toContain('fernando_chuglonso')
  expect(awards).toContain('chug_norris')
  await api.deleteTrack(admin, track)
  expect(leader()).not.toContain('chug_norris')
  await api.mutateBin(admin, 'restore', 'tracks', track)
  expect(leader()).toContain('chug_norris')
})

test('historical championships count toward most wins and only the latest confers the current title', async () => {
  const best = (await api.createUser('ach-best')).id
  const latestWinner = (await api.createUser('ach-current')).id
  const socket = await api.adminSocket()
  const cups = [
    { year: 2019, user: best },
    { year: 2021, user: latestWinner },
    { year: 2020, user: best },
    { year: 2022, user: best, suffix: ' Qualifier' },
  ].map(row => ({
    ...row,
    session: Bun.randomUUIDv7(),
    tournament: Bun.randomUUIDv7(),
  }))
  await api.importRows(
    'sessions',
    cups.map(({ session, year, suffix }) => ({
      id: session,
      name: `Chugmania World Championship ${year}${suffix ?? ''}`,
      date: new Date(Date.UTC(year, 0, 1)),
    }))
  )
  await api.importRows(
    'tournaments',
    cups.map(({ session, tournament }) => ({ id: tournament, session }))
  )
  await api.importRows(
    'tournamentPlayers',
    cups.map(({ tournament, user }) => ({
      tournament,
      user,
      admission: 0,
      rating: 600,
      publishedRank: 1,
    }))
  )
  for (const { session, user } of cups) {
    expect(await api.getCup(socket, session)).toMatchObject({
      completed: true,
      matches: [],
      standings: [{ user, rank: 1 }],
    })
  }
  for (const winner of [best, latestWinner])
    expect(held(winner)).toContain('hall_of_chug')
  expect(held(best)).toContain('royal_world_champion')
  expect(held(best)).not.toContain('world_champion')
  expect(held(latestWinner)).toContain('world_champion')
  expect(held(latestWinner)).not.toContain('royal_world_champion')
})
