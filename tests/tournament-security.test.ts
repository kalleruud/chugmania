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
  assert(draft.configKey)
  await assert.rejects(
    TournamentManager.onUpdate(mod, {
      config: draft.config,
      configKey: draft.configKey,
    }),
    api.denied
  )
  await assert.rejects(api.startCup(admin, draft), {
    message: loc.no.tournament.awaitingSignups,
  })
})

async function prepareDraft(prefix: string) {
  const client = async (name: string, role: 'user' | 'moderator' | 'admin') =>
    api.listen(
      await api.createUser(prefix + '-' + name, role),
      tournamentSockets
    )
  const clients = {
    owner: await client('owner', 'moderator'),
    admin: await client('admin', 'admin'),
    mod: await client('mod', 'moderator'),
    player: await client('player', 'user'),
  }
  const { socket } = clients.owner
  const users = Object.values(clients).map(c => c.user)
  const date = new Date(Date.now() + 3600000)
  const session = await api.createSession(socket, users, date)
  const { configKey: initialKey } = await api.draftCup(socket, session)
  const editors = new Set([clients.owner.user.id, clients.admin.user.id])

  async function save(mode: PreviewVisibility, actor = socket) {
    const { configKey, config } = await api.getCup(socket, session)
    assert(configKey)
    const saved = await TournamentManager.onUpdate(actor, {
      configKey,
      config: { ...config, previewVisibility: mode },
    })
    api.assertResponse(saved)
    assert(saved.details)
    return saved.details
  }

  return { clients, users, date, session, initialKey, editors, save }
}

type Draft = Awaited<ReturnType<typeof prepareDraft>>

const visibility = {
  visible: { tracks: true, groups: true, matches: true },
  hide_tracks: { tracks: false, groups: true, matches: true },
  groups_only: { tracks: false, groups: true, matches: false },
  stats_only: { tracks: false, groups: false, matches: false },
}

async function checkViews(
  cup: Draft,
  full: TournamentDetails,
  mode: PreviewVisibility,
  sender = cup.clients.owner.socket.id
) {
  const { clients, editors, session } = cup
  for (const { socket, emit, user } of Object.values(clients)) {
    const label = `${user.firstName} / ${full.status} / ${mode}`
    const check = <T>(value: T) => expect(value, label)
    const view = await api.getCup(socket, session)
    const [event, rows, actor] = emit.mock.lastCall ?? []
    check(event).toBe('all_tournaments')
    check(actor).toBe(sender)
    assert(Array.isArray(rows), label)
    check(rows.filter((row: TournamentDetails) => row.id === full.id)).toEqual([
      view,
    ])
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
      for (const { id } of [...cup.users, ...full.groups])
        check(JSON.stringify(view)).not.toContain(id)
    if (!matches) check(view.matches).toEqual([])
    else if (tracks) check(view.matches).toEqual(full.matches)
    else
      check(view.matches.map(m => [m.id, m.track])).toEqual(
        full.matches.map(m => [m.id, null])
      )
  }
}

test('each draft visibility mode filters matches, tracks and participants on fetch and broadcast', async () => {
  const cup = await prepareDraft('views')
  for (const mode of Object.keys(visibility) as PreviewVisibility[]) {
    const actor =
      mode === 'hide_tracks'
        ? cup.clients.admin.socket
        : cup.clients.owner.socket
    const draft = await cup.save(mode, actor)
    expect(draft.schedule?.lateAfter).toBe(cup.date.getTime())
    await checkViews(cup, draft, mode, actor.id)
  }

  const { socket, user } = cup.clients.owner
  for (const mode of ['visible', 'stats_only'] satisfies PreviewVisibility[]) {
    const { configKey, config } = await api.getCup(socket, cup.session)
    assert(configKey)
    const lap = api.postLap(socket, { user: user.id, duration: 60000 })
    const saved = TournamentManager.onUpdate(socket, {
      configKey,
      config: { ...config, previewVisibility: mode },
    })
    await Promise.all([lap, saved])
    await checkViews(cup, await api.getCup(socket, cup.session), mode)
  }
})

test('stale edits and unauthorized draft changes are rejected before starting', async () => {
  const cup = await prepareDraft('edits')
  const { clients, session, initialKey: stale } = cup
  const { owner, admin, mod, player } = clients
  assert(stale)
  const draft = await cup.save('stats_only')
  const { config, configKey, previewKey } = draft
  assert(configKey && previewKey)
  const preview = { ...config, groupsCount: 0 }
  const broadcasts = player.emit.mock.calls.length
  const proposed = await TournamentManager.onPreview(owner.socket, preview)
  api.assertResponse(proposed)
  expect(proposed.details.matches).toHaveLength(3)
  expect(player.emit.mock.calls).toHaveLength(broadcasts)
  expect(await api.getCup(owner.socket, session)).toEqual(draft)
  expect(
    await TournamentManager.onUpdate(owner.socket, { config, configKey: stale })
  ).toEqual({
    success: false,
    message: loc.no.tournament.conflict,
    details: draft,
  })
  for (const { socket } of [mod, player]) {
    await assert.rejects(
      TournamentManager.onPreview(socket, preview),
      api.denied
    )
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
    TournamentManager.onUpdate(admin.socket, {
      config: { ...config, owner: admin.user.id },
      configKey,
    }),
    api.denied
  )
  const off = await TournamentManager.onUpdate(owner.socket, {
    config: { ...preview, advancementCount: 0 },
    configKey,
  })
  api.assertResponse(off)
  assert(off.details)
  expect(off.details.matches).toEqual([])
  const view = await TournamentManager.onGet(player.socket, { session })
  api.assertResponse(view)
  expect(view.details).toBeNull()
  await assert.rejects(api.startCup(owner.socket, off.details), {
    message: loc.no.tournament.disabled,
  })
})

test('role changes, withdrawal and deletion update access before and after launch', async () => {
  const cup = await prepareDraft('roles')
  const { clients, session } = cup
  const { socket, user: owner } = clients.owner
  const { user: admin } = clients.admin
  const { user: player, emit } = clients.player
  const draft = await cup.save('stats_only')
  const { configKey, previewKey } = draft
  assert(configKey && previewKey)
  const editor = await api.adminSocket()
  const demote = (id: string) => api.editUser(editor, { id, role: 'user' })
  await demote(admin.id)
  cup.editors.delete(admin.id)
  await checkViews(cup, draft, 'stats_only', editor.id)
  const moderator = clients.mod.user.id
  await api.editUser(editor, { id: moderator, role: 'admin' })
  cup.editors.add(moderator)
  await checkViews(cup, draft, 'stats_only', editor.id)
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
  await checkViews(cup, conflict.details, 'stats_only')
  expect(conflict.details.participants.map(p => p.user)).not.toContain(
    player.id
  )
  await api.rsvp(socket, session, player.id, 'yes')
  await demote(owner.id)
  await api.deleteUser(editor, owner.id)
  await assert.rejects(api.getCup(socket, session), api.denied)
  await api.mutateBin(editor, 'restore', 'users', owner.id)
  const refreshed = await api.getCup(socket, session)
  expect(refreshed.canConfigure).toBe(true)
  const started = await api.startCup(socket, refreshed)
  await checkViews(cup, started, 'visible')
  await api.deleteUser(editor, player.id)
  expect(emit.mock.lastCall?.slice(0, 2)).toEqual(['all_tournaments', []])
})
