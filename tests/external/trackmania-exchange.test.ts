import { describe, expect, test } from 'bun:test'
import { assertResponse } from '../utils'
import { EXTERNAL_TIMEOUT_MS, trackImporter } from './utils'

describe('trackmania.exchange', () => {
  const importTrack = trackImporter('external-exchange')

  test(
    'imports a map from its page link',
    async () => {
      const response = await importTrack(
        'https://trackmania.exchange/mapshow/372390'
      )
      assertResponse(response)

      expect(response.track).toMatchObject({
        game: 'next',
        uid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
        mapId: 'b59b8cec-ae03-4173-bbc8-b0caf49a32bc',
        name: 'CarCoaster',
        author: 'TMesports',
        authorUrl: 'https://trackmania.exchange/usershow/133974',
        mapType: 'TrackMania\\TM_Race',
        authorMedalMs: 534719,
        goldMedalMs: 567000,
        silverMedalMs: 642000,
        bronzeMedalMs: 803000,
        isLaps: true,
        totalLaps: 6,
      })
    },
    EXTERNAL_TIMEOUT_MS
  )
})
