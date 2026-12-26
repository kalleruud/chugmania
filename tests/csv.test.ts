import loc from '@common/locale/locales'
import type { CsvTable } from '@common/models/importCsv'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import CsvParser from '../backend/src/utils/csv-parser'
import { latest } from './setup'
import * as api from './utils'

test('CSV is admin-only and excludes private tables and password hashes', async () => {
  const admin = await api.adminSocket()
  const player = await api.loginAs('csv-player')
  const users = { table: 'users' } satisfies { table: CsvTable }
  await assert.rejects(AdminManager.onExportCsv(player, users), api.denied)
  await assert.rejects(
    AdminManager.onImportCsv(player, {
      ...users,
      content: 'id,firstName\na,b',
    }),
    api.denied
  )
  await assert.rejects(AdminManager.onImportCsv(admin, users as never), {
    message: loc.no.error.messages.invalid_request('ImportCsvRequest'),
  })
  await assert.rejects(
    AdminManager.onExportCsv(player, { table: 'apiTokens' as never }),
    api.denied
  )
  for (const name of ['apiTokens', 'webhookCaptures', 'webhookEvents']) {
    const table = name as CsvTable
    await assert.rejects(
      AdminManager.onExportCsv(admin, { table }),
      /Unknown CSV table/
    )
    await assert.rejects(
      AdminManager.onImportCsv(admin, { table, content: 'id,user\na,b' }),
      /Unknown CSV table/
    )
  }
  const result = await AdminManager.onExportCsv(admin, users)
  api.assertResponse(result)
  expect(result.csv).not.toContain('passwordHash')
})

test('CSV round trips preserve numeric track names and hide metadata without route points', async () => {
  const admin = await api.adminSocket()
  async function roundTrip(table: CsvTable, content: string) {
    const load = (content: string) =>
      AdminManager.onImportCsv(admin, { table, content })
    const imported = await load(content)
    api.assertResponse(imported)
    expect(imported.created).toBe(1)
    const exported = await AdminManager.onExportCsv(admin, { table })
    api.assertResponse(exported)
    expect(await CsvParser.toObjects(exported.csv)).toMatchObject(
      await CsvParser.toObjects(content)
    )
    const reimported = await load(exported.csv)
    api.assertResponse(reimported)
    expect(reimported.created).toBe(0)
    expect(reimported.updated).toBe(1)
  }
  await roundTrip(
    'tracks',
    'id,name,uid,environment,mapType,nickname,author,game,goldMedalMs,isLaps\ncsv-track,001,00042,002,003,"Route, ""A""",007,next,12000,true'
  )
  await roundTrip(
    'trackMetadata',
    'id,track,status,routeVersion,lengthM\ncsv-meta,csv-track,ready,1,1234'
  )
  const track = latest('all_tracks').find(t => t.id === 'csv-track')
  expect(track).toMatchObject({
    name: '001',
    uid: '00042',
    environment: '002',
    mapType: '003',
    nickname: 'Route, "A"',
    author: '007',
    level: null,
    goldMedalMs: 12000,
    isLaps: true,
    metadata: null,
  })
})
