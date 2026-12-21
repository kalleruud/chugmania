import type {
  AchievementType,
  EarnedAchievement,
} from '@common/models/achievement'
import type { TournamentConfig } from '@common/models/tournament'
import type { User } from '@common/models/user'
import { getTournamentStages } from '@common/utils/tournament'
import { describe, expect, mock, test } from 'bun:test'
import assert from 'node:assert/strict'
import {
  matches,
  sessions,
  timeEntries,
  tournamentPlayers,
  tournaments,
} from '../backend/database/schema'
import WebhookSource from '../backend/database/sources/webhook.source'
import AchievementManager from '../backend/src/managers/achievement.manager'
import AdminManager from '../backend/src/managers/admin.manager'
import MatchManager from '../backend/src/managers/match.manager'
import SessionManager from '../backend/src/managers/session.manager'
import TimeEntryManager from '../backend/src/managers/timeEntry.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import TrackManager from '../backend/src/managers/track.manager'
import UserManager from '../backend/src/managers/user.manager'
import { broadcast, type TypedSocket } from '../backend/src/server'
import { db } from './setup'
import { assertResponse, createTracks, createUser, login } from './utils'

const broadcastMock = broadcast as ReturnType<typeof mock>

function fetchAchievements(user: string) {
  const snapshot = AchievementManager.getAchievements()
  return {
    held: snapshot.earned.filter(a => a.user === user).map(a => a.type),
    entries: snapshot.stats[user]?.results ?? 0,
  }
}

function unlockedSince(callIndex: number, user: string): AchievementType[] {
  return broadcastMock.mock.calls
    .slice(callIndex)
    .filter(([event]) => event === 'achievement_unlocked')
    .flatMap(([, payload]) => payload as EarnedAchievement[])
    .filter(a => a.user === user)
    .map(a => a.type)
}

async function postLap(
  socket: TypedSocket,
  user: string,
  track: string,
  duration: number | null
) {
  await TimeEntryManager.onPostTimeEntry(socket, {
    type: 'CreateTimeEntryRequest',
    user,
    track,
    duration,
  }).then(assertResponse)
}

function insertLaps(user: string, track: string, durations: number[]) {
  db.insert(timeEntries)
    .values(durations.map(duration => ({ user, track, duration })))
    .run()
}

async function playTournament(
  admin: User,
  name: string,
  date: Date,
  players: User[],
  winner: User
) {
  const socket = await login(admin)
  const session = Bun.randomUUIDv7()
  await SessionManager.onCreateSession(socket, {
    type: 'CreateSessionRequest',
    id: session,
    name,
    date,
  }).then(assertResponse)
  for (const player of players)
    await SessionManager.onRsvpSession(socket, {
      type: 'RsvpSessionRequest',
      session,
      user: player.id,
      response: 'yes',
    }).then(assertResponse)
  const [track] = createTracks()
  const config: TournamentConfig = {
    session,
    groupsCount: 2,
    advancementCount: 1,
    eliminationType: 'single',
    owner: admin.id,
    previewVisibility: 'visible',
    stageTracks: {},
    tieBreakerTrack: track.id,
  }
  for (const stage of getTournamentStages(config, players.length))
    config.stageTracks[stage] = [track.id]
  const draft = await TournamentManager.onCreate(socket, { session })
  assertResponse(draft)
  assert(draft.details?.configKey)
  const saved = await TournamentManager.onUpdate(socket, {
    config,
    configKey: draft.details.configKey,
  })
  assertResponse(saved)
  assert(saved.details?.previewKey)
  await TournamentManager.onStart(socket, {
    session,
    previewKey: saved.details.previewKey,
  }).then(assertResponse)

  for (;;) {
    const response = await TournamentManager.onGet(socket, { session })
    assertResponse(response)
    assert(response.details)
    if (response.details.completed) return
    const match = response.details.matches.find(
      m => m.user1 && m.user2 && m.status !== 'completed'
    )
    assert(match, 'Tournament stalled')
    const matchWinner = [match.user1, match.user2].includes(winner.id)
      ? winner.id
      : match.user1
    await MatchManager.onEditMatch(socket, {
      type: 'EditMatchRequest',
      id: match.id,
      status: 'completed',
      winner: matchWinner,
    }).then(assertResponse)
  }
}

describe('Achievements', () => {
  test.serial(
    'rebuilds existing achievements silently and publishes progress without duplicate unlocks',
    async () => {
      const user = createUser('ach-startup', 'user', 'ach-startup')
      const socket = await login(user)
      const [track] = createTracks()
      insertLaps(
        user.id,
        track.id,
        Array.from({ length: 20 }, () => 60000)
      )

      const start = broadcastMock.mock.calls.length
      await AchievementManager.initialize()
      expect(fetchAchievements(user.id)).toEqual({
        held: ['noob', 'chugger'],
        entries: 20,
      })
      expect(broadcastMock.mock.calls.slice(start)).toEqual([])

      await postLap(socket, user.id, track.id, 59000)
      expect(fetchAchievements(user.id).entries).toBe(21)
      expect(unlockedSince(start, user.id)).toEqual([])
      expect(broadcastMock).toHaveBeenCalledWith(
        'all_achievements',
        AchievementManager.getAchievements()
      )
    }
  )

  test.serial(
    'counts completed results, not DNFs, toward the entry ladder',
    async () => {
      const user = createUser('ach-entries', 'user', 'ach-entries')
      const socket = await login(user)
      const [track] = createTracks()
      insertLaps(
        user.id,
        track.id,
        Array.from({ length: 18 }, () => 60000)
      )
      await postLap(socket, user.id, track.id, null)
      expect(fetchAchievements(user.id)).toEqual({
        held: ['noob'],
        entries: 18,
      })

      const callIndex = broadcastMock.mock.calls.length
      await postLap(socket, user.id, track.id, 59000)
      await postLap(socket, user.id, track.id, 58000)

      expect(unlockedSince(callIndex, user.id)).toEqual(['chugger'])
      expect(broadcastMock).toHaveBeenCalledWith('achievement_unlocked', [
        expect.objectContaining({
          user: user.id,
          type: 'chugger',
          name: 'ach-entries',
        }),
      ])
      const { held, entries } = fetchAchievements(user.id)
      expect(entries).toBe(20)
      expect(held.toSorted()).toEqual(['chugger', 'noob'])
    }
  )

  test.serial(
    'awards Noob until five matches and Lance Stroll to the worst record',
    async () => {
      const admin = createUser('ach-match-admin', 'admin', 'ach-match-admin')
      const socket = await login(admin)
      const winner = createUser('ach-match-winner', 'user', 'ach-match-winner')
      const loser = createUser('ach-match-loser', 'user', 'ach-match-loser')
      const [track] = createTracks()

      for (let i = 0; i < 5; i++)
        await MatchManager.onCreateMatch(socket, {
          type: 'CreateMatchRequest',
          user1: winner.id,
          user2: loser.id,
          track: track.id,
          status: 'completed',
          winner: winner.id,
        }).then(assertResponse)

      expect(fetchAchievements(winner.id)).toEqual({
        held: [],
        entries: 5,
      })
      expect(fetchAchievements(loser.id).held).toEqual(['lance_stroll'])
    }
  )

  test.serial('skips DNF seats in timed matches', async () => {
    const admin = await login(createUser('ach-dnf-admin', 'admin'))
    const finisher = createUser('ach-dnf-finisher', 'user', 'ach-dnf-finisher')
    const dnf = createUser('ach-dnf', 'user', 'ach-dnf')
    const [track] = createTracks()
    const session = db
      .insert(sessions)
      .values({ name: 'DNF Night', date: new Date() })
      .returning()
      .get()
    const capture = WebhookSource.createCapture({
      gameId: Bun.randomUUIDv7(),
      session: session.id,
      totalPlayers: 2,
      sourceGame: 'turbo',
      pluginName: 'TM Webhooks',
      pluginVersion: '1.0.0',
    })
    db.insert(matches)
      .values([
        {
          user1: finisher.id,
          user2: dnf.id,
          track: track.id,
          winner: finisher.id,
          user1DurationMs: 50000,
          status: 'completed',
          webhookCapture: capture.id,
        },
        {
          user1: finisher.id,
          user2: dnf.id,
          track: track.id,
          winner: dnf.id,
          status: 'completed',
        },
      ])
      .run()
    await postLap(admin, finisher.id, track.id, 60000)

    expect(fetchAchievements(finisher.id).entries).toBe(3)
    expect(fetchAchievements(dnf.id).entries).toBe(1)
  })

  test.serial('ranks players on tracks with more than 10 players', async () => {
    const admin = createUser('ach-track-admin', 'admin', 'ach-track-admin')
    const socket = await login(admin)
    const fastest = createUser('ach-fastest', 'user', 'ach-fastest')
    const second = createUser('ach-second', 'user', 'ach-second')
    const smallTrackLeader = createUser('ach-small', 'user', 'ach-small')
    const fillers = Array.from({ length: 9 }, (_, i) =>
      createUser(`ach-filler-${i}`, 'user', `ach-filler-${i}`)
    )
    const tracks = createTracks(4)
    for (const track of tracks.slice(0, 3)) {
      insertLaps(fastest.id, track.id, [40000])
      insertLaps(second.id, track.id, [41000])
      for (const filler of fillers) insertLaps(filler.id, track.id, [50000])
    }
    insertLaps(smallTrackLeader.id, tracks[3].id, [30000])
    for (const filler of fillers) insertLaps(filler.id, tracks[3].id, [50000])
    await postLap(socket, fillers[0].id, tracks[0].id, 51000)

    const trackLadder: AchievementType[] = [
      'kimi_chugonelli',
      'charles_lechug',
      'fernando_chuglonso',
      'chug_norris',
    ]
    const ladder = (user: string) =>
      fetchAchievements(user).held.filter(type => trackLadder.includes(type))
    expect(ladder(fastest.id).toSorted()).toEqual(trackLadder.toSorted())
    expect(ladder(second.id).toSorted()).toEqual(
      trackLadder.slice(0, 3).toSorted()
    )
    expect(ladder(smallTrackLeader.id)).toEqual([])

    const callIndex = broadcastMock.mock.calls.length
    await postLap(socket, second.id, tracks[0].id, 39000)
    expect(ladder(fastest.id)).not.toContain('chug_norris')
    expect(ladder(second.id)).not.toContain('chug_norris')
    expect(unlockedSince(callIndex, fastest.id)).toEqual([])

    await postLap(socket, fastest.id, tracks[0].id, 38000)
    expect(ladder(fastest.id)).toContain('chug_norris')
    expect(
      unlockedSince(callIndex, fastest.id).filter(
        type => type === 'chug_norris'
      )
    ).toHaveLength(1)
  })

  test.serial(
    'only ranks active tracks with eleven distinct recorded times',
    async () => {
      const socket = await login(createUser('ach-delete-admin', 'admin'))
      const leader = createUser('ach-delete-leader')
      const last = createUser('ach-delete-last')
      const [track] = createTracks()
      const before = AchievementManager.getAchievements().eligibleTracks
      insertLaps(leader.id, track.id, [30000, 31000])
      for (let i = 0; i < 9; i++)
        insertLaps(createUser(`ach-delete-${i}`).id, track.id, [50000])
      await postLap(socket, last.id, track.id, null)
      expect(AchievementManager.getAchievements().eligibleTracks).toBe(before)
      await postLap(socket, last.id, track.id, 60000)
      expect(fetchAchievements(leader.id).held).toContain('kimi_chugonelli')

      await TrackManager.onDeleteTrack(socket, {
        type: 'DeleteTrackRequest',
        id: track.id,
      }).then(assertResponse)
      expect(AchievementManager.getAchievements().eligibleTracks).toBe(before)
      expect(fetchAchievements(leader.id).held).not.toContain('kimi_chugonelli')

      await AdminManager.onMutateRecycleBin(socket, {
        table: 'tracks',
        id: track.id,
        action: 'restore',
      }).then(assertResponse)
      expect(AchievementManager.getAchievements().eligibleTracks).toBe(
        before + 1
      )
      expect(fetchAchievements(leader.id).held).toContain('kimi_chugonelli')
    }
  )

  test.serial('moves achievements to the kept player on merge', async () => {
    const admin = await login(createUser('ach-merge-admin', 'admin'))
    const kept = createUser('ach-merge-kept', 'user', 'ach-merge-kept')
    const duplicate = createUser('ach-merge-dup', 'user', 'ach-merge-dup')
    const [track] = createTracks()
    insertLaps(
      duplicate.id,
      track.id,
      Array.from({ length: 19 }, () => 60000)
    )
    await postLap(admin, duplicate.id, track.id, 59000)
    expect(fetchAchievements(duplicate.id).held).toContain('chugger')

    await UserManager.onMergeUsers(admin, {
      type: 'MergeUsersRequest',
      source: kept.id,
      target: duplicate.id,
    }).then(assertResponse)

    expect(fetchAchievements(kept.id).held).toContain('chugger')
    expect(fetchAchievements(duplicate.id).held).toEqual([])
  })

  test.serial('awards CMWC titles and the most championship wins', async () => {
    const admin = createUser('ach-cup-admin', 'admin', 'ach-cup-admin')
    const champion = createUser('ach-champion', 'user', 'ach-champion')
    const latest = createUser('ach-latest', 'user', 'ach-latest')
    const players = [
      champion,
      latest,
      createUser('ach-cup-a', 'user', 'ach-cup-a'),
      createUser('ach-cup-b', 'user', 'ach-cup-b'),
    ]

    await playTournament(
      admin,
      'Chugmania World Championship 2031',
      new Date(Date.UTC(2031, 0, 1)),
      players,
      champion
    )
    await playTournament(
      admin,
      'Chugmania World Championship 2030',
      new Date(Date.UTC(2030, 0, 1)),
      players,
      champion
    )
    for (const month of [3, 6])
      await playTournament(
        admin,
        'Spring Cup',
        new Date(Date.UTC(2031, month, 1)),
        players,
        latest
      )
    await playTournament(
      admin,
      'Chugmania World Championship 2033 Qualifier',
      new Date(Date.UTC(2033, 0, 1)),
      players,
      players[2]
    )
    await playTournament(
      admin,
      'Chugmania World Championship 2032',
      new Date(Date.UTC(2032, 0, 1)),
      players,
      latest
    )

    const historical = createUser('ach-historical')
    const { id: session } = db
      .insert(sessions)
      .values({
        name: 'Chugmania World Championship 2020',
        date: new Date(Date.UTC(2020, 0, 1)),
      })
      .returning()
      .get()
    const { id: tournament } = db
      .insert(tournaments)
      .values({ session })
      .returning()
      .get()
    db.insert(tournamentPlayers)
      .values({
        tournament,
        user: historical.id,
        admission: 0,
        rating: 600,
        publishedRank: 1,
      })
      .run()
    await AchievementManager.initialize()
    const result = await TournamentManager.onGet(await login(historical), {
      session,
    })
    assertResponse(result)
    expect(result.details).toMatchObject({
      completed: true,
      matches: [],
      groups: [],
      standings: [{ user: historical.id, rank: 1 }],
    })
    const historicalHeld = fetchAchievements(historical.id).held
    expect(historicalHeld).toContain('hall_of_chug')
    expect(historicalHeld).not.toContain('world_champion')
    expect(historicalHeld).not.toContain('royal_world_champion')
    const championHeld = fetchAchievements(champion.id).held
    expect(championHeld).toContain('hall_of_chug')
    expect(championHeld).toContain('royal_world_champion')
    expect(championHeld).not.toContain('world_champion')
    const latestHeld = fetchAchievements(latest.id).held
    expect(latestHeld).toContain('hall_of_chug')
    expect(latestHeld).toContain('world_champion')
    expect(latestHeld).not.toContain('royal_world_champion')
  })
})
