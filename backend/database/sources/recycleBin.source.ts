import loc from '@common/locale/locales'
import {
  recycleTables,
  type RecycleItem,
  type RecyclePage,
  type RecyclePageRequest,
  type RecycleRecord,
  type RecycleRecordRequest,
  type RecycleRequest,
  type RecycleTable,
} from '@common/models/recycleBin'
import { getTrackName } from '@common/models/track'
import { formatTime } from '@common/utils/time'
import { and, eq, getTableColumns, inArray, isNotNull, sql } from 'drizzle-orm'
import { getTableConfig } from 'drizzle-orm/sqlite-core'
import db from '../database'
import * as schema from '../schema'
import TransactionSource from './transaction.source'

const { trackMetadata, trackRoutePoints, ...tables } = schema

type DeletedRow = { table: RecycleTable; id: string; deletedAt: number }

function deletedRows() {
  return sql.join(
    recycleTables.map(name => {
      const table = tables[name]
      return sql`select ${name} as "table", ${table.id} as "id", ${table.deletedAt} as "deletedAt" from ${table} where ${table.deletedAt} is not null`
    }),
    sql` union all `
  )
}

function userName(id: string | null | undefined) {
  if (!id) return undefined
  const user = db
    .select()
    .from(tables.users)
    .where(eq(tables.users.id, id))
    .get()
  if (!user) return undefined
  return [user.firstName, user.lastName].filter(Boolean).join(' ')
}

function trackName(id: string | null | undefined) {
  if (!id) return undefined
  const track = db
    .select()
    .from(tables.tracks)
    .where(eq(tables.tracks.id, id))
    .get()
  return track ? `#${getTrackName(track)}` : undefined
}

function sessionName(id: string | null | undefined) {
  if (!id) return undefined
  return db
    .select({ name: tables.sessions.name })
    .from(tables.sessions)
    .where(eq(tables.sessions.id, id))
    .get()?.name
}

function tournamentName(id: string) {
  const tournament = db
    .select({ session: tables.tournaments.session })
    .from(tables.tournaments)
    .where(eq(tables.tournaments.id, id))
    .get()
  return sessionName(tournament?.session)
}

function duration(ms: number | null | undefined) {
  return ms === null || ms === undefined ? undefined : formatTime(ms, true)
}

function titleParts(table: RecycleTable, id: string): (string | undefined)[] {
  switch (table) {
    case 'users':
      return [userName(id)]
    case 'tracks':
      return [trackName(id)]
    case 'sessions':
      return [sessionName(id)]
    case 'timeEntries': {
      const entry = db
        .select()
        .from(tables.timeEntries)
        .where(eq(tables.timeEntries.id, id))
        .get()
      if (!entry) return []
      const result = [
        trackName(entry.track),
        duration(entry.duration) ?? entry.status,
      ]
      const user = userName(entry.user)
      if (user) return [user, ...result]
      return [...result, sessionName(entry.session)]
    }
    case 'matches': {
      const match = db
        .select()
        .from(tables.matches)
        .where(eq(tables.matches.id, id))
        .get()
      if (!match) return []
      const players = [userName(match.user1), userName(match.user2)]
        .filter(Boolean)
        .join(' vs ')
      return [players, trackName(match.track)]
    }
    case 'sessionSignups': {
      const signup = db
        .select()
        .from(tables.sessionSignups)
        .where(eq(tables.sessionSignups.id, id))
        .get()
      return [userName(signup?.user), sessionName(signup?.session)]
    }
    case 'tournaments': {
      const tournament = db
        .select()
        .from(tables.tournaments)
        .where(eq(tables.tournaments.id, id))
        .get()
      return [sessionName(tournament?.session)]
    }
    case 'tournamentStages': {
      const stage = db
        .select()
        .from(tables.tournamentStages)
        .where(eq(tables.tournamentStages.id, id))
        .get()
      if (!stage) return []
      return [tournamentName(stage.tournament), stage.stage]
    }
    case 'tournamentGroups': {
      const group = db
        .select()
        .from(tables.tournamentGroups)
        .where(eq(tables.tournamentGroups.id, id))
        .get()
      if (!group) return []
      return [tournamentName(group.tournament), group.name]
    }
    case 'tournamentPlayers': {
      const player = db
        .select()
        .from(tables.tournamentPlayers)
        .where(eq(tables.tournamentPlayers.id, id))
        .get()
      if (!player) return []
      return [userName(player.user), tournamentName(player.tournament)]
    }
    case 'tournamentMatches': {
      const match = db
        .select()
        .from(tables.tournamentMatches)
        .where(eq(tables.tournamentMatches.id, id))
        .get()
      if (!match) return []
      return [
        tournamentName(match.tournament),
        `${match.bracket} ${match.round}.${match.order}`,
      ]
    }
    case 'tournamentMatchSlots': {
      const slot = db
        .select()
        .from(tables.tournamentMatchSlots)
        .where(eq(tables.tournamentMatchSlots.id, id))
        .get()
      if (!slot) return []
      const holder =
        slot.kind === 'player' ? userName(slot.slotHolderId) : slot.kind
      return [holder, `#${slot.position}`]
    }
    case 'webhookCaptures': {
      const capture = db
        .select()
        .from(tables.webhookCaptures)
        .where(eq(tables.webhookCaptures.id, id))
        .get()
      if (!capture) return []
      return [sessionName(capture.session), capture.gameId]
    }
    case 'webhookEvents': {
      const event = db
        .select()
        .from(tables.webhookEvents)
        .where(eq(tables.webhookEvents.id, id))
        .get()
      if (!event) return []
      return [event.type, `#${event.sequence}`]
    }
  }
}

function getTitle(table: RecycleTable, id: string) {
  return titleParts(table, id).filter(Boolean).join(' · ') || id
}

export default class RecycleBinSource {
  static getRecord(request: RecycleRecordRequest): RecycleRecord {
    const table = tables[request.table]
    const record = db
      .select()
      .from(table)
      .where(and(eq(table.id, request.id), isNotNull(table.deletedAt)))
      .get()
    if (!record) throw new Error(loc.no.admin.recycleBin.missing)
    const details: Record<string, unknown> = { ...record }
    delete details.passwordHash
    return { record: details, relations: RecycleBinSource.relations(request) }
  }

  private static relations({ table: name }: RecycleRecordRequest) {
    const table = tables[name]
    const columns = Object.entries(getTableColumns(table))
    const relations: Record<string, RecycleTable> = {}
    for (const fk of getTableConfig(table).foreignKeys) {
      const reference = fk.reference()
      if (reference.columns.length !== 1) continue
      const field = columns.find(
        ([, column]) => column === reference.columns[0]
      )?.[0]
      const target = recycleTables.find(
        candidate => tables[candidate] === reference.foreignTable
      )
      if (field && target) relations[field] = target
    }
    return relations
  }

  static getSignature() {
    const [{ count, sum }] = db.all<{ count: number; sum: number | null }>(
      sql`select count(*) as "count", sum("deletedAt") as "sum" from (${deletedRows()})`
    )
    return `${count}:${sum ?? 0}`
  }

  static getPage({ offset, limit }: RecyclePageRequest): RecyclePage {
    const rows = db.all<DeletedRow>(
      sql`select * from (${deletedRows()}) order by "deletedAt" desc, "table", "id" limit ${limit} offset ${offset}`
    )
    const [{ total }] = db.all<{ total: number }>(
      sql`select count(*) as "total" from (${deletedRows()})`
    )
    const items: RecycleItem[] = rows.map(row => ({
      table: row.table,
      id: row.id,
      title: getTitle(row.table, row.id),
      deletedAt: new Date(row.deletedAt),
    }))
    return { items, total }
  }

  static mutate(request: RecycleRequest, reconcile: () => void) {
    return TransactionSource.run(() => {
      const table = tables[request.table]
      const record = db
        .select()
        .from(table)
        .where(and(eq(table.id, request.id), isNotNull(table.deletedAt)))
        .get()
      if (!record) throw new Error(loc.no.admin.recycleBin.missing)
      if (request.action === 'delete') {
        for (const candidate of Object.values(tables)) {
          for (const fk of getTableConfig(candidate).foreignKeys) {
            const reference = fk.reference()
            if (reference.foreignTable !== table) continue
            if (fk.onDelete === 'cascade' && !isRecyclable(candidate)) continue
            const referenced = db
              .select({ id: candidate.id })
              .from(candidate)
              .where(
                and(
                  ...reference.columns.map((column, index) =>
                    eq(
                      column,
                      sql`(select ${reference.foreignColumns[index]} from ${table} where ${table.id} = ${request.id})`
                    )
                  )
                )
              )
              .get()
            if (referenced) throw new Error(loc.no.admin.recycleBin.inUse)
          }
        }
        RecycleBinSource.checkLogicalDependents(request)
        db.delete(table).where(eq(table.id, request.id)).run()
      } else {
        RecycleBinSource.restore(request.table, request.id)
      }
      reconcile()
    })
  }

  private static checkLogicalDependents(request: RecycleRequest) {
    const slots = tables.tournamentMatchSlots
    const kinds: (typeof slots.$inferSelect.kind)[] = []
    if (request.table === 'users') kinds.push('player')
    if (request.table === 'tournamentGroups') kinds.push('group_rank')
    if (request.table === 'tournamentMatches')
      kinds.push('match_winner', 'match_loser')
    if (
      kinds.length &&
      db
        .select({ id: slots.id })
        .from(slots)
        .where(
          and(eq(slots.slotHolderId, request.id), inArray(slots.kind, kinds))
        )
        .get()
    )
      throw new Error(loc.no.admin.recycleBin.inUse)
    if (
      request.table === 'tracks' &&
      db
        .select({ id: tables.tournamentStages.id })
        .from(tables.tournamentStages)
        .where(
          sql`exists (select 1 from json_each(${tables.tournamentStages.tracks}) where value = ${request.id})`
        )
        .get()
    )
      throw new Error(loc.no.admin.recycleBin.inUse)
  }

  private static restore(name: RecycleTable, id: string) {
    const table = tables[name]
    for (const fk of getTableConfig(table).foreignKeys) {
      const reference = fk.reference()
      const parent = Object.values(tables).find(
        candidate => candidate === reference.foreignTable
      )
      if (!parent) continue
      const deletedParent = db
        .select({ id: parent.id })
        .from(parent)
        .where(
          and(
            isNotNull(parent.deletedAt),
            ...reference.foreignColumns.map((column, index) =>
              eq(
                column,
                sql`(select ${reference.columns[index]} from ${table} where ${table.id} = ${id})`
              )
            )
          )
        )
        .get()
      if (deletedParent) throw new Error(loc.no.admin.recycleBin.deletedParent)
    }
    if (name === 'tournamentMatchSlots') {
      const slot = db
        .select()
        .from(tables.tournamentMatchSlots)
        .where(eq(tables.tournamentMatchSlots.id, id))
        .get()
      if (!slot) throw new Error(loc.no.admin.recycleBin.missing)
      const parent = slotParent(slot.kind)
      const record = db
        .select({ deletedAt: parent.deletedAt })
        .from(parent)
        .where(eq(parent.id, slot.slotHolderId))
        .get()
      if (!record || record.deletedAt)
        throw new Error(loc.no.admin.recycleBin.deletedParent)
    }
    if (name === 'tournamentStages') {
      const stage = db
        .select()
        .from(tables.tournamentStages)
        .where(eq(tables.tournamentStages.id, id))
        .get()
      for (const trackId of stage?.tracks ?? []) {
        const track = db
          .select({ deletedAt: tables.tracks.deletedAt })
          .from(tables.tracks)
          .where(eq(tables.tracks.id, trackId))
          .get()
        if (!track || track.deletedAt)
          throw new Error(loc.no.admin.recycleBin.deletedParent)
      }
    }
    db.update(table).set({ deletedAt: null }).where(eq(table.id, id)).run()
    if (name === 'tournamentMatches') {
      const slots = db
        .select()
        .from(tables.tournamentMatchSlots)
        .where(eq(tables.tournamentMatchSlots.tournamentMatch, id))
        .all()
      if (slots.length !== 2) throw new Error(loc.no.admin.recycleBin.missing)
      for (const slot of slots)
        RecycleBinSource.restore('tournamentMatchSlots', slot.id)
    }
  }
}
function isRecyclable(table: unknown) {
  return recycleTables.some(name => tables[name] === table)
}

function slotParent(
  kind: typeof tables.tournamentMatchSlots.$inferSelect.kind
) {
  if (kind === 'player') return tables.users
  if (kind === 'group_rank') return tables.tournamentGroups
  return tables.tournamentMatches
}
