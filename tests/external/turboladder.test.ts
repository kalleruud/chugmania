import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { EXTERNAL_TIMEOUT_MS, generateMinimap } from './utils'

describe('api.turboladder.futurecat.pt', () => {
  test(
    'draws a campaign minimap from a leaderboard replay',
    async () => {
      const { minimap, sectors } = await generateMinimap({
        name: '005',
        game: 'turbo',
        platform: 'pc',
        level: 'white',
        uid: '7HR4Rv5hCUnOtrtuKSmVy67bcJ0',
      })

      assert(
        minimap?.status === 'ready',
        minimap?.failureReason ?? 'No minimap'
      )
      expect(minimap.sourceUrl).toMatch(
        /^https:\/\/mp\d+-(pc|ps4|xb1)\.turbo\.trackmania\.com(:443)?\/data\/official_replays\//
      )
      expect(sectors).toBe(4)
    },
    EXTERNAL_TIMEOUT_MS
  )
})
