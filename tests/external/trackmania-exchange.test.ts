import { describe, expect, test } from 'bun:test'
import { EXTERNAL_TIMEOUT_MS, importTrack } from './utils'

describe('trackmania.exchange', () => {
  test(
    'imports a map from its page link',
    async () => {
      const track = await importTrack(
        'https://trackmania.exchange/mapshow/372390'
      )

      expect(track).toMatchObject({
        game: 'next',
        uid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
        mapId: 'b59b8cec-ae03-4173-bbc8-b0caf49a32bc',
        exchangeId: 372390,
        name: 'CarCoaster',
        author: 'TMesports',
        authorId: '133974',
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
