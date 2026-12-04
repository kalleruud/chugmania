import loc from '@common/locale/locales'
import { trackAuthorUrl, trackLinks } from '@common/models/track'
import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { assertResponse } from '../utils'
import { EXTERNAL_TIMEOUT_MS, generateMinimap, trackImporter } from './utils'

describe('players.turbo.trackmania.com', () => {
  const importTrack = trackImporter('external-turbo')

  test(
    'imports a custom track',
    async () => {
      const response = await importTrack(
        'https://players.turbo.trackmania.com/pc/maps/AUwUSBPJfTIRYMUo6gKeM3Zp9ig'
      )
      assertResponse(response)

      expect(response.track).toMatchObject({
        game: 'turbo',
        platform: 'pc',
        level: 'custom',
        name: '022',
        author: 'Tante-satyre',
        authorId: 'xalyvasy-pc56f3ad2b83dc5',
        environment: 'Canyon',
        authorMedalMs: 132636,
        goldMedalMs: 141000,
        silverMedalMs: 160000,
        bronzeMedalMs: 199000,
        isLaps: true,
      })
      expect(trackAuthorUrl(response.track)).toBe(
        'https://players.turbo.trackmania.com/pc/profile/xalyvasy-pc56f3ad2b83dc5'
      )
      const links = trackLinks(response.track)
      assert(links)
      expect(links.page).toBe(
        'https://players.turbo.trackmania.com/pc/maps/AUwUSBPJfTIRYMUo6gKeM3Zp9ig'
      )
      const download = await fetch(links.download, { method: 'HEAD' })
      expect(download.status).toBe(200)
    },
    EXTERNAL_TIMEOUT_MS
  )

  test(
    'imports a campaign track',
    async () => {
      const response = await importTrack(
        'https://players.turbo.trackmania.com/pc/maps/2HfsNUIdzA2guwQNaB7iSLrfl4n'
      )
      assertResponse(response)

      expect(response.track).toMatchObject({
        game: 'turbo',
        level: 'blue',
        name: '085',
        author: 'Nadeo',
        authorId: 'Nadeo',
        environment: 'Canyon',
        authorMedalMs: null,
        goldMedalMs: 177924,
        silverMedalMs: 206171,
        bronzeMedalMs: 252134,
        isLaps: true,
      })
    },
    EXTERNAL_TIMEOUT_MS
  )

  test(
    'reports a removed track as not found',
    async () => {
      await assert.rejects(
        importTrack(
          'https://players.turbo.trackmania.com/pc/maps/chugmaniaMissingTrack0000'
        ),
        { message: loc.no.tracks.import.notFound }
      )
    },
    EXTERNAL_TIMEOUT_MS
  )

  test(
    'draws a custom track minimap from the ghost in its map file',
    async () => {
      const { minimap, sectors } = await generateMinimap({
        name: '022',
        game: 'turbo',
        platform: 'pc',
        level: 'custom',
        uid: 'AUwUSBPJfTIRYMUo6gKeM3Zp9ig',
      })

      assert(
        minimap?.status === 'ready',
        minimap?.failureReason ?? 'No minimap'
      )
      expect(minimap).toMatchObject({
        sourceUrl:
          'https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/AUwUSBPJfTIRYMUo6gKeM3Zp9ig.Map.Gbx',
      })
      expect(sectors).toBe(4)
    },
    EXTERNAL_TIMEOUT_MS
  )
})
