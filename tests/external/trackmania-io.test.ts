import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { EXTERNAL_TIMEOUT_MS, generateMinimap } from './utils'

describe('trackmania.io', () => {
  test(
    'draws a minimap from a leaderboard ghost',
    async () => {
      const { minimap } = await generateMinimap({
        name: 'CarCoaster',
        game: 'next',
        platform: 'pc',
        level: 'custom',
        uid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
        isLaps: true,
        totalLaps: 6,
      })

      assert(
        minimap?.status === 'ready',
        minimap?.failureReason ?? 'No minimap'
      )
      expect(minimap.sourceUrl).toStartWith(
        'https://trackmania.io/api/download/ghost/'
      )
    },
    EXTERNAL_TIMEOUT_MS
  )
})
