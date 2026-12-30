import loc from '@common/locale/locales'
import { getSessionQueue } from '@common/utils/activeEntry'
import {
  firstPendingMatch,
  pendingMatches,
  stageName,
  upperStage,
} from '@common/utils/tournament'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import CsvParser from '../backend/src/utils/csv-parser'
import { broadcast, latest } from './setup'
import * as api from './utils'

test('opening rounds separate top seeds and group rivals in 8- and 16-player brackets', async () => {
  const socket = await api.adminSocket()
  const players = await api.createUsers(
    Array.from({ length: 16 }, (_, i) => `seed-${i}`)
  )
  const eight = [1, 8, 4, 5, 2, 7, 3, 6]
  for (const [groupsCount, order] of [
    [1, eight],
    [2, eight],
    [4, [1, 16, 3, 14, 6, 11, 8, 9, 2, 15, 4, 13, 5, 12, 7, 10]],
  ] satisfies [number, number[]][]) {
    const size = order.length
    const session = await api.createSession(socket, players.slice(0, size))
    const { groups, matches } = await api.draftCup(socket, session, {
      groupsCount,
      advancementCount: size / groupsCount,
    })
    const seeds = Array.from({ length: size }, (_, i) =>
      loc.no.tournament.groupSlot(
        1 + Math.floor(i / groupsCount),
        groups[i % groupsCount].code
      )
    )
    const seats = matches
      .filter(m => m.stage === upperStage(size))
      .flatMap(m => [m.tournament?.slot1, m.tournament?.slot2])
    expect(seats, `${groupsCount} qualifying groups`).toEqual(
      order.map(seed => seeds[seed - 1])
    )
    const names = new Set(matches.map(m => stageName(m.stage)))
    expect(names.has('Åttendelsfinale')).toBe(size === 16)
  }
}, 15000)

test('tied group winners race for first place and a direct bracket skips byes', async () => {
  const pool = await api.cup('pool', 8, { groupsCount: 2, advancementCount: 0 })
  const [a, b, c, d, e, f, g, h] = pool.seededIds
  await pool.play('group', a, b, h, g, e, f, d, c, a, b, d, c)
  const result = pool.state()
  expect(result.completed).toBe(false)
  expect(result.matches).toHaveLength(12)
  expect(result.groups.map(group => group.standings[0].user)).toEqual([a, b])
  const required = result.tieBreakers.filter(lap => lap.required)
  expect(required.map(lap => lap.user).sort()).toEqual([a, b])
  await pool.lap(a, { duration: 11000 })
  await pool.lap(b, { duration: 10000 })
  expect(pool.state().completed).toBe(true)
  expect(pool.state().standings[0].user).toBe(b)

  const cup = await api.cup('direct', 5, { groupsCount: 0 })
  const [one, two, , four] = cup.seededIds
  expect(cup.state().groups).toEqual([])
  expect(cup.state().matches).toHaveLength(4)
  await cup.play('quarter', four)
  await cup.play('semi', one, two)
  await cup.play('final', two)
  expect(cup.state().completed).toBe(true)
  expect(cup.state().standings[0].user).toBe(two)
}, 15000)

test('single elimination locks played rounds and applies published ranks only when complete', async () => {
  const single = await api.cup('single', 8, {
    groupsCount: 4,
    advancementCount: 1,
  })
  const { state, round, play, edit, lap, seededIds, socket } = single
  const [al, bo, cy, di, ed, fi, go, hu] = seededIds
  expect(round('group').map(m => m.user2)).toEqual(seededIds.slice(4).reverse())
  await play('group', ...seededIds.slice(0, 4))
  const [group] = round('group')
  const times = {
    user1DurationMs: 61234,
    user2DurationMs: 62345,
    user1ChugDurationMs: 7014,
    user2ChugDurationMs: 8125,
  }
  await edit(group.id, times)
  expect(round('group')[0]).toMatchObject({ ...times, winner: al })
  await play('semi', al, bo)
  await api.swapSeats(socket, group.id)
  expect(round('group')[0]).toMatchObject({
    user1: hu,
    user2: al,
    winner: al,
    user1DurationMs: times.user2DurationMs,
    user2DurationMs: times.user1DurationMs,
    user1ChugDurationMs: times.user2ChugDurationMs,
    user2ChugDurationMs: times.user1ChugDurationMs,
  })
  await assert.rejects(edit(group.id, { winner: null, status: 'planned' }), {
    message: loc.no.tournament.downstream + 'SF01, SF02',
  })
  await play('final', al)
  const { tieBreakers } = state()
  const ranks = () => state().standings.map(s => s.rank)
  expect(ranks()).toEqual([1, 2, 3, 3, 5, 5, 5, 5])
  expect(tieBreakers).toHaveLength(6)
  expect(tieBreakers.every(lap => !lap.required)).toBe(true)
  await lap(hu, { duration: 12000 })
  expect(ranks()).toEqual([1, 2, 3, 3, 5, 6, 6, 6])
  await lap(go, { duration: 10000 })
  await lap(fi, { duration: 11000 })
  await lap(di, { status: 'cancelled' })
  await lap(cy, { status: 'cancelled' })
  expect(ranks()).toEqual([1, 2, 3, 3, 5, 6, 7, 8])
  const { standings, id } = state()
  expect(standings.slice(4).map(s => s.user)).toEqual([go, fi, hu, ed])

  const table = 'tournamentPlayers'
  const exported = await AdminManager.onExportCsv(socket, { table })
  api.assertResponse(exported)
  const rows = await CsvParser.toObjects(exported.csv)
  const published = standings
    .toReversed()
    .map(({ user }, i) => ({ user, rank: i + 1 }))
  const updates = published.map(({ user, rank }) => {
    const row = rows.find(r => r.tournament === id && r.user === user)
    assert(row)
    return { id: row.id, publishedRank: rank }
  })
  await api.importRows(table, updates.slice(0, 1))
  expect(state().standings).toEqual(standings)
  await api.importRows(table, updates.slice(1))
  expect(state().standings).toEqual(published)
  await edit(round('final')[0].id, { status: 'planned', winner: null })
  expect(state().completed).toBe(false)
}, 30000)

test('double elimination routes losers through a grand final reset', async () => {
  const {
    play,
    round,
    state,
    socket,
    seededIds: [amy, ben, cora, drew, eve, finn, gina, hal],
  } = await api.cup('double', 8, {
    groupsCount: 4,
    advancementCount: 2,
    eliminationType: 'double',
  })
  await play('group', amy, ben, cora, drew)
  await play('quarter', amy, cora, ben, drew)
  await play('loser_quarter', gina, finn)
  await play('semi', amy, ben)
  expect(round('loser_semi').map(m => m.user2)).toEqual([drew, cora, null])
  await play('loser_semi', drew, cora, cora)
  await play('final', amy)
  await play('loser_final', ben)
  const { id } = round('grand_final')[0]
  await api.swapSeats(socket, id)
  expect(pendingMatches(state().matches).map(m => m.id)).toEqual([id])
  await play('grand_final', ben)
  expect(firstPendingMatch(state().matches)?.stage).toBe('grand_final_reset')
  expect(round('grand_final_reset')[0]).toMatchObject({
    user1: ben,
    user2: amy,
    status: 'planned',
  })
  expect(state().completed).toBe(false)
  await play('grand_final_reset', ben)
  expect(state().completed).toBe(true)
  expect(state().standings.map(s => s.user)).toEqual([
    ben,
    amy,
    cora,
    drew,
    finn,
    gina,
    eve,
    hal,
  ])
}, 30000)

test('tie-breaks set queue and final seats, survive reopening and remain after cup deletion', async () => {
  const {
    round,
    state,
    edit,
    lap,
    socket,
    session,
    players,
    seededIds: [a, b, c, d],
  } = await api.cup('tie')
  const groups = round('group')
  const standalone = await api.createMatch(socket, session)
  const queue = () => getSessionQueue(session, [standalone], [], state())
  expect(queue().now?.entry.id).toBe(groups[0].id)
  for (const m of groups) {
    const pair = [m.user1, m.user2].sort()
    const winner = pair[0] === a && pair[1] === c ? c : pair[0]
    await edit(m.id, { winner, status: 'completed' })
  }
  const laps = state().tieBreakers
  expect(laps.map(l => l.user).sort()).toEqual([a, b, c])
  expect(laps.every(l => l.required)).toBe(true)
  expect(queue().now?.kind).toBe('timeEntry')
  expect(queue().next.at(-1)?.entry.id).toBe(standalone.id)
  const driver = await api.login(players[2])
  const owned = { message: loc.no.tournament.owned }
  await assert.rejects(
    api.postLap(driver, { user: c, session, tieBreaker: true }),
    owned
  )
  await assert.rejects(lap(c, { status: 'cancelled' }, driver), owned)
  await lap(a, { duration: 10000 })
  await lap(b, { duration: 10000 })
  expect(round('final')[0]).toMatchObject({ user1: null, user2: null })
  const seat = (user1: string | null) => edit(round('final')[0].id, { user1 })
  await assert.rejects(seat('outside-cup'), {
    message: loc.no.tournament.invalidParticipant,
  })
  await seat(b)
  expect(round('final')[0].user1).toBe(b)
  await seat(null)
  expect(round('final')[0].user1).toBeNull()
  await lap(c, { status: 'cancelled' })
  expect(round('final')[0]).toMatchObject({ user1: a, user2: b })
  for (const user of [a, b])
    await lap(user, { status: 'cancelled', duration: null })
  const saved = state().tieBreakers
  expect(saved.map(l => l.status)).toEqual([
    'cancelled',
    'cancelled',
    'cancelled',
  ])
  const { id, winner } = round('group')[0]
  await edit(id, { winner: null, status: 'planned' })
  expect(round('final')[0]).toMatchObject({ user1: null, user2: null })
  await edit(id, { winner, status: 'completed' })
  expect(state().tieBreakers).toEqual(saved)
  expect(round('final')[0]).toMatchObject({ user1: a, user2: b })
  await lap(c, { status: 'cancelled', duration: 5000 })
  expect(state().tieBreakers.find(l => l.user === c)?.status).toBe('completed')
  expect(round('final')[0]).toMatchObject({ user1: c, user2: a })
  const tieBreakers = () =>
    latest('all_time_entries')
      .filter(l => l.session === session && l.tieBreaker)
      .sort((x, y) => x.id.localeCompare(y.id))
  const recorded = tieBreakers()
  expect(recorded.map(l => l.user).sort()).toEqual([a, b, c])
  const final = round('final')[0]
  await edit(final.id, { status: 'cancelled', winner: c })
  await assert.rejects(lap(b, { duration: 1000 }), {
    message: loc.no.tournament.downstream + 'F01',
  })
  expect(state().standings.map(s => s.user)).toEqual([c, a, b, d])

  broadcast.mockClear()
  await TournamentManager.onDelete(socket, {
    session,
    deleteRelatedResults: false,
  }).then(api.assertResponse)
  expect(latest('all_matches').find(m => m.id === final.id)).toMatchObject({
    status: 'completed',
    winner: c,
  })
  expect(tieBreakers()).toEqual(recorded)
}, 30000)

test('drafts hide linked matches and planned tie-breaks from shared feeds', async () => {
  const socket = await api.adminSocket()
  const player = await api.createUser('draft-driver')
  const session = await api.createSession(socket, [player])
  const standalone = await api.createMatch(socket, session)
  const draft = await api.draftCup(socket, session)
  expect(latest('all_matches').some(m => m.id === standalone.id)).toBe(true)
  await api.importRows('tournamentMatches', [
    {
      tournament: draft.id,
      matchId: standalone.id,
      bracket: 'upper',
      round: 1,
      order: 1,
    },
  ])
  expect(latest('all_matches').some(m => m.id === standalone.id)).toBe(false)
  const lap = { session, user: player.id, tieBreaker: true }
  broadcast.mockClear()
  await api.importRows('timeEntries', [
    { ...lap, id: 'draft-played', status: 'completed', duration: 5000 },
    { ...lap, id: 'draft-planned', status: 'planned' },
    { ...lap, id: 'draft-cancelled', status: 'cancelled' },
  ])
  const visible = latest('all_time_entries').filter(l => l.session === session)
  expect(visible.map(l => l.id).sort()).toEqual([
    'draft-cancelled',
    'draft-played',
  ])
}, 15000)

test('merged group seats survive saving a tournament result', async () => {
  const { socket, round, seededIds, edit } = await api.cup('merge-cup')
  const source = (await api.createUser('merged')).id
  const target = seededIds[3]
  const seats = () => round('group').flatMap(m => [m.user1, m.user2])
  expect(seats()).toContain(target)
  await api.mergeUsers(socket, source, target)
  const match = round('group').find(
    m => m.user1 === source || m.user2 === source
  )
  assert(match)
  await edit(match.id, { winner: source, status: 'completed' })
  expect(round('group').find(m => m.id === match.id)?.winner).toBe(source)
  expect(seats()).not.toContain(target)
  expect(seats().filter(id => id === source)).toHaveLength(3)
}, 15000)

test('an invalid group import rolls back earlier edits in the same request', async () => {
  const { socket, session, state } = await api.cup('atomic', 4, {
    groupsCount: 2,
    advancementCount: 1,
  })
  const { id, groups } = state()
  await assert.rejects(
    AdminManager.onImportCsv(socket, {
      table: 'tournamentGroups',
      content: `id,tournament,name\n${groups[0].id},${id},Changed\n${groups[1].id},missing,Rejected`,
    }),
    /FOREIGN KEY/
  )
  expect((await api.getCup(socket, session)).groups).toEqual(groups)
})
