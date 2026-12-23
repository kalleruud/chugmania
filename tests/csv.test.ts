import type { CsvTable } from '@common/models/importCsv'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import MinimapSource from '../backend/database/sources/minimap.source'
import AdminManager from '../backend/src/managers/admin.manager'
import TrackManager from '../backend/src/managers/track.manager'
import { assertResponse, createTracks, createUser, login } from './utils'

test('CSV rejects private token and webhook tables even for admins', async () => {
  const admin = await login(createUser('csv-private-admin', 'admin'))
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
})

test('track CSV round trips preserve numeric text and numeric medal times', async () => {
  const socket = await login(createUser('csv-track-admin', 'admin'))
  const imported = await AdminManager.onImportCsv(socket, {
    table: 'tracks',
    content:
      'id,name,uid,author,environment,mapType,game,level,goldMedalMs,isLaps\ncsv-numeric-track,001,00042,007,002,003,turbo,custom,12000,true\ncsv-nonlap-track,002,00043,008,004,005,turbo,custom,13000,false',
  })
  assertResponse(imported)
  expect(imported).toMatchObject({ created: 2, updated: 0 })
  const exported = await AdminManager.onExportCsv(socket, { table: 'tracks' })
  assertResponse(exported)
  const reimported = await AdminManager.onImportCsv(socket, {
    table: 'tracks',
    content: exported.csv,
  })
  assertResponse(reimported)
  expect(reimported.created).toBe(0)
  expect(reimported.updated).toBeGreaterThanOrEqual(2)
  const tracks = await TrackManager.getAllTracks()
  expect(tracks.find(track => track.id === 'csv-numeric-track')).toMatchObject({
    name: '001',
    uid: '00042',
    author: '007',
    environment: '002',
    mapType: '003',
    goldMedalMs: 12000,
    isLaps: true,
  })
  expect(tracks.find(track => track.id === 'csv-nonlap-track')).toMatchObject({
    name: '002',
    uid: '00043',
    isLaps: false,
  })
})

test('track CSV imports allow unknown levels and preserve raw map metadata', async () => {
  const socket = await login(createUser('csv-map-metadata-admin', 'admin'))
  assertResponse(
    await AdminManager.onImportCsv(socket, {
      table: 'tracks',
      content:
        'id,name,game,environment,mapType\ncsv-next-map,Next map,next,Stadium,TrackMania\\TM_Race\ncsv-unknown-map,Unknown map,next,,',
    })
  )
  const tracks = await TrackManager.getAllTracks()
  expect(tracks.find(track => track.id === 'csv-next-map')).toMatchObject({
    level: null,
    environment: 'Stadium',
    mapType: 'TrackMania\\TM_Race',
    game: 'next',
  })
  expect(tracks.find(track => track.id === 'csv-unknown-map')).toMatchObject({
    level: null,
    environment: null,
    mapType: null,
  })
})

test('track metadata CSV exports and imports its rows', async () => {
  const socket = await login(createUser('csv-metadata-admin', 'admin'))
  const [track] = createTracks()
  MinimapSource.save(
    { track: track.id, status: 'ready', routeVersion: 1, lengthM: 1234 },
    [],
    null
  )
  const exported = await AdminManager.onExportCsv(socket, {
    table: 'trackMetadata',
  })
  assertResponse(exported)
  expect(exported.csv).toContain(track.id)
  const reimported = await AdminManager.onImportCsv(socket, {
    table: 'trackMetadata',
    content: exported.csv,
  })
  assertResponse(reimported)
  expect(reimported.created).toBe(0)
  expect(reimported.updated).toBeGreaterThanOrEqual(1)
  expect(
    MinimapSource.getAttempts().find(a => a.track === track.id)
  ).toMatchObject({ status: 'ready', routeVersion: 1 })
})

test('imported track metadata without route points is read again', async () => {
  const socket = await login(createUser('csv-metadata-import-admin', 'admin'))
  const [routed, track] = createTracks(2)
  MinimapSource.save(
    { track: routed.id, status: 'ready', routeVersion: 1, lengthM: 10 },
    [
      { x: 0, y: 0, z: 0, distanceM: 0, kind: 'start' },
      { x: 10, y: 0, z: 0, distanceM: 10, kind: 'finish' },
    ],
    null
  )
  const imported = await AdminManager.onImportCsv(socket, {
    table: 'trackMetadata',
    content: `id,track,status,routeVersion,lengthM\ncsv-metadata-row,${track.id},ready,1,1234`,
  })
  assertResponse(imported)
  expect(imported).toMatchObject({ created: 1, updated: 0 })
  const tracks = await TrackManager.getAllTracks()
  expect(tracks.find(t => t.id === track.id)?.metadata).toBeNull()
  expect(
    MinimapSource.getAttempts().find(a => a.track === track.id)
  ).toMatchObject({ status: 'ready', hasRoute: false })
  expect(
    MinimapSource.getAttempts().find(a => a.track === routed.id)
  ).toMatchObject({ hasRoute: true })
})
