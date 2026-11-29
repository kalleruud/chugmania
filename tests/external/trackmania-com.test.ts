import { describe, expect, test } from 'bun:test'
import { assertResponse } from '../utils'
import { EXTERNAL_TIMEOUT_MS, trackImporter } from './utils'

describe('trackmania.com', () => {
  const importTrack = trackImporter('external-trackmania-com')

  test(
    'imports a track by looking up its uid',
    async () => {
      const response = await importTrack(
        'https://www.trackmania.com/tracks/a22v0nplKvkZ7pRNLYekEz4C14m'
      )
      assertResponse(response)

      expect(response.track).toMatchObject({
        game: 'next',
        uid: 'a22v0nplKvkZ7pRNLYekEz4C14m',
        name: 'Mount Stratos',
        author: 'Laku27',
        authorUrl: 'https://trackmania.exchange/usershow/55340',
        authorMedalMs: 56531,
        bronzeMedalMs: 85000,
        isLaps: false,
      })
    },
    EXTERNAL_TIMEOUT_MS
  )
})
