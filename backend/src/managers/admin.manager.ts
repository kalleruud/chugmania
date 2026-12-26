import { parseRequest, requests } from '@backend/src/models/requests'
import loc from '@common/locale/locales'
import type { CsvTable } from '@common/models/importCsv'
import type { EventReq, EventRes } from '@common/models/socket.io'
import type { z } from 'zod'
import AdminSource from '../../database/sources/admin.source'
import RecycleBinSource from '../../database/sources/recycleBin.source'
import {
  broadcast,
  broadcastApiTokens,
  notifyRecycleBin,
  type TypedSocket,
} from '../server'
import CsvParser from '../utils/csv-parser'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import MinimapManager from './minimap/minimap.manager'
import RatingManager from './rating.manager'
import ResultManager from './result.manager'
import SessionManager from './session.manager'
import TournamentManager from './tournament/tournament.manager'
import TrackManager from './track.manager'
import UserManager from './user.manager'

export default class AdminManager {
  static async onGetRecycleRecord(
    socket: TypedSocket,
    raw: EventReq<'get_recycle_record'>
  ): Promise<EventRes<'get_recycle_record'>> {
    await AuthManager.checkAuth(socket, ['admin'])
    const request = parseRequest(requests.get_recycle_record, raw)
    return { success: true, ...RecycleBinSource.getRecord(request) }
  }

  private static recycleSignature: string | undefined

  static recycleBinChanged() {
    const previous = AdminManager.recycleSignature
    AdminManager.recycleSignature = RecycleBinSource.getSignature()
    return previous !== undefined && previous !== AdminManager.recycleSignature
  }

  static async onGetRecycleBin(
    socket: TypedSocket,
    raw: EventReq<'get_recycle_bin'>
  ): Promise<EventRes<'get_recycle_bin'>> {
    await AuthManager.checkAuth(socket, ['admin'])
    const request = parseRequest(requests.get_recycle_bin, raw)
    return { success: true, ...RecycleBinSource.getPage(request) }
  }

  static async onMutateRecycleBin(
    socket: TypedSocket,
    raw: EventReq<'mutate_recycle_bin'>
  ): Promise<EventRes<'mutate_recycle_bin'>> {
    await AuthManager.checkAuth(socket, ['admin'])
    const request = parseRequest(requests.mutate_recycle_bin, raw)
    const before = TournamentManager.getAllTournaments().flatMap(tournament => {
      const state = TournamentManager.getState(tournament.config.session)
      return state ? [state] : []
    })
    RecycleBinSource.mutate(request, () => {
      for (const state of before)
        TournamentManager.reconcile(state.config.session, state)
      TournamentManager.reconcileAll()
    })
    await notifyRecycleBin(socket)
    RatingManager.recalculate()
    const [users, tracks, sessions] = await Promise.all([
      UserManager.getAllUsers(),
      TrackManager.getAllTracks(),
      SessionManager.getAllSessions(),
    ])
    const results = ResultManager.load()
    broadcast('all_users', users)
    if (request.table === 'users' && request.action === 'restore')
      broadcastApiTokens(request.id)
    broadcast('all_tracks', tracks)
    broadcast('all_sessions', sessions)
    broadcast('all_time_entries', results.timeEntries)
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)
    return { success: true }
  }

  private static importRows(
    tableName: CsvTable,
    data: Record<string, unknown>[]
  ) {
    const before = TournamentManager.getAllTournaments().flatMap(tournament => {
      const state = TournamentManager.getState(tournament.config.session)
      return state ? [state] : []
    })
    return AdminSource.importRows(tableName, data, () => {
      for (const state of before)
        TournamentManager.reconcile(state.config.session, state)
      TournamentManager.reconcileAll()
    })
  }

  private static async csvRequest<T extends z.ZodType>(
    socket: TypedSocket,
    schema: T,
    raw: { table?: unknown } | null | undefined
  ): Promise<z.output<T>> {
    const result = schema.safeParse(raw)
    if (
      !result.success &&
      (typeof raw?.table !== 'string' ||
        result.error.issues.some(issue => issue.path[0] !== 'table'))
    ) {
      throw new Error(
        loc.no.error.messages.invalid_request(schema.description ?? 'Request')
      )
    }
    await AuthManager.checkAuth(socket, ['admin'])
    if (!result.success) throw new Error('Unknown CSV table')
    return result.data
  }

  static async onImportCsv(
    socket: TypedSocket,
    raw: EventReq<'import_csv'>
  ): Promise<EventRes<'import_csv'>> {
    const request = await AdminManager.csvRequest(
      socket,
      requests.import_csv,
      raw
    )

    console.debug(
      new Date().toISOString(),
      socket.id,
      'Received CSV file:',
      request.table
    )
    const data = await CsvParser.toObjects(request.content)
    for (const row of data) delete row.webhookCapture
    const imported = AdminManager.importRows(request.table, data)

    console.info(
      new Date().toISOString(),
      socket.id,
      `Imported ${data.length} ${request.table}`
    )

    RatingManager.recalculate()

    const [users, tracks, sessions] = await Promise.all([
      UserManager.getAllUsers(),
      TrackManager.getAllTracks(),
      SessionManager.getAllSessions(),
    ])
    const results = ResultManager.load()

    broadcast('all_users', users)
    if (request.table === 'users' && imported.updated) broadcastApiTokens()
    broadcast('all_tracks', tracks)
    MinimapManager.refresh()
    broadcast('all_sessions', sessions)
    broadcast('all_time_entries', results.timeEntries)
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return {
      success: true,
      ...imported,
    }
  }

  private static filterColumnsForExport(
    tableName: CsvTable,
    records: object[]
  ): Record<string, unknown>[] {
    const excludeColumns = new Set(['webhookCapture'])
    if (tableName === 'users') excludeColumns.add('passwordHash')

    return records.map(record => {
      const filtered: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(record)) {
        if (!excludeColumns.has(key)) {
          filtered[key] = value
        }
      }
      return filtered
    })
  }

  static async onExportCsv(
    socket: TypedSocket,
    raw: EventReq<'export_csv'>
  ): Promise<EventRes<'export_csv'>> {
    const request = await AdminManager.csvRequest(
      socket,
      requests.export_csv,
      raw
    )

    console.debug(
      new Date().toISOString(),
      socket.id,
      'Exporting CSV table:',
      request.table
    )

    const records = AdminSource.getRows(request.table)

    // Filter out sensitive columns
    const filtered = AdminManager.filterColumnsForExport(request.table, records)

    const csv = CsvParser.toCsv(filtered)
    if (!csv) {
      throw new Error(loc.no.error.messages.missing_data)
    }

    return {
      success: true,
      csv,
    }
  }
}
