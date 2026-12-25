import loc from '@common/locale/locales'
import type {
  PreviewVisibility,
  TournamentDetails,
} from '@common/models/tournament'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import { tournamentSockets } from './setup'
import * as api from './utils'

test('only admins can configure an ownerless draft and signups are required to start', async () => {
  const admin = await api.adminSocket()
  const mod = await api.loginAs('unassigned', 'moderator')
  const session = await api.createSession(mod)
  await api.importRows('tournaments', [{ session, status: 'draft' }])
  const draft = await api.getCup(admin, session)
  expect(draft.canConfigure).toBe(true)
  expect((await api.getCup(mod, session)).canConfigure).toBe(false)
  await assert.rejects(api.startCup(admin, draft), {
    message: loc.no.tournament.awaitingSignups,
  })
})

test('draft visibility and permissions follow roles on fetch and broadcast', async () => {
  const owner = await api.createUser('cup-owner', 'moderator')
  const admin = await api.createUser('cup-admin', 'admin')
  const mod = await api.createUser('cup-mod', 'moderator')
  const player = await api.createUser('cup-player')
  const users = [owner, admin, mod, player]
  const clients = await Promise.all(
    users.map(user => api.listen(user, tournamentSockets))
  )
  const [{ socket }, { socket: boss }] = clients
  const date = new Date(Date.now() + 3600000)
  const session = await api.createSession(socket, users, date)
  const editors = new Set([owner.id, admin.id])
  const visibility = {
    visible: { tracks: true, groups: true, matches: true },
    hide_tracks: { tracks: false, groups: true, matches: true },
    groups_only: { tracks: false, groups: true, matches: false },
    stats_only: { tracks: false, groups: false, matches: false },
  }
  async function checkViews(
    full: TournamentDetails,
    mode: PreviewVisibility,
    sender = socket.id
  ) {
    for (const { socket, emit, user } of clients) {
      const label = `${user.firstName} / ${full.status} / ${mode}`
      const check = <T>(value: T) => expect(value, label)
      const view = await api.getCup(socket, session)
      const [event, rows, actor] = emit.mock.lastCall ?? []
      check(event).toBe('all_tournaments')
      check(actor).toBe(sender)
      assert(Array.isArray(rows), label)
      check(
        rows.filter((row: TournamentDetails) => row.id === full.id)
      ).toEqual([view])
      check(view.config.previewVisibility).toBe(mode)
      const canConfigure = editors.has(user.id)
      if (canConfigure || full.status === 'started') {
        check(view).toEqual({ ...full, canConfigure })
        continue
      }
      const { tracks, groups, matches } = visibility[mode]
      check(view).toMatchObject({
        canConfigure: false,
        previewKey: null,
        configKey: null,
        workloadSummary: full.workloadSummary,
        standings: [],
        tieBreakers: [],
      })
      const { stageTracks, tieBreakerTrack } = full.config
      assert(tieBreakerTrack)
      check(view.config.stageTracks).toEqual(tracks ? stageTracks : {})
      check(view.config.tieBreakerTrack).toBe(tracks ? tieBreakerTrack : null)
      check(view.schedule).toEqual(
        !tracks && full.schedule
          ? { ...full.schedule, startsAt: {} }
          : full.schedule
      )
      if (!tracks) check(JSON.stringify(view)).not.toContain(tieBreakerTrack)
      check(view.groups).toEqual(groups ? full.groups : [])
      check(view.participants).toEqual(groups ? full.participants : [])
      if (!groups)
        for (const { id } of [...users, ...full.groups])
          check(JSON.stringify(view)).not.toContain(id)
      if (!matches) check(view.matches).toEqual([])
      else if (tracks) check(view.matches).toEqual(full.matches)
      else
        check(view.matches.map(m => [m.id, m.track])).toEqual(
          full.matches.map(m => [m.id, null])
        )
    }
  }
  let draft = await api.draftCup(socket, session)
  const stale = draft.configKey
  assert(stale)
  for (const mode of Object.keys(visibility) as PreviewVisibility[]) {
    const { configKey, config } = draft
    assert(configKey)
    const actor = mode === 'hide_tracks' ? boss : socket
    const saved = await TournamentManager.onUpdate(actor, {
      configKey,
      config: { ...config, previewVisibility: mode },
    })
    api.assertResponse(saved)
    assert(saved.details)
    draft = saved.details
    expect(draft.schedule?.lateAfter).toBe(date.getTime())
    await checkViews(draft, mode, actor.id)
  }
  const { config, configKey, previewKey } = draft
  assert(configKey && previewKey)
  expect(
    await TournamentManager.onUpdate(socket, { config, configKey: stale })
  ).toEqual({
    success: false,
    message: loc.no.tournament.conflict,
    details: draft,
  })
  for (const { socket } of clients.slice(2)) {
    for (const key of [configKey, stale])
      await assert.rejects(
        TournamentManager.onUpdate(socket, { config, configKey: key }),
        api.denied
      )
    await assert.rejects(
      TournamentManager.onStart(socket, { session, previewKey }),
      api.denied
    )
    await assert.rejects(
      TournamentManager.onDelete(socket, {
        session,
        deleteRelatedResults: true,
      }),
      api.denied
    )
  }
  await assert.rejects(
    TournamentManager.onUpdate(boss, {
      config: { ...config, owner: admin.id },
      configKey,
    }),
    api.denied
  )
  const editor = await api.adminSocket()
  const demote = (id: string) => api.editUser(editor, { id, role: 'user' })
  await demote(admin.id)
  editors.delete(admin.id)
  await checkViews(draft, 'stats_only', editor.id)
  await api.rsvp(socket, session, player.id, 'no')
  const conflict = await TournamentManager.onStart(socket, {
    session,
    previewKey,
  })
  expect(conflict).toMatchObject({
    success: false,
    message: loc.no.tournament.conflict,
    details: {
      canConfigure: true,
      configKey,
      workloadSummary: { participants: 3 },
      schedule: null,
    },
  })
  assert('details' in conflict && conflict.details)
  await checkViews(conflict.details, 'stats_only')
  expect(conflict.details.participants.map(p => p.user)).not.toContain(
    player.id
  )
  await api.rsvp(socket, session, player.id, 'yes')
  await demote(owner.id)
  const refreshed = await api.getCup(socket, session)
  expect(refreshed.canConfigure).toBe(true)
  const started = await api.startCup(socket, refreshed)
  await checkViews(started, 'visible')
  await api.deleteUser(editor, player.id)
  expect(clients[3].emit.mock.lastCall?.slice(0, 2)).toEqual([
    'all_tournaments',
    [],
  ])
}, 15000)
