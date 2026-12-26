import { describe, expect, test } from 'bun:test'
import { EXTERNAL_TIMEOUT_MS, generateMinimap } from './utils'

describe('trackmania.io', () => {
  test(
    'draws a minimap from a leaderboard ghost',
    async () => {
      const { sourceUrl } = await generateMinimap({
        name: 'CarCoaster',
        game: 'next',
        platform: 'pc',
        level: 'custom',
        uid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
        isLaps: true,
        totalLaps: 6,
      })

      expect(sourceUrl).toStartWith('https://trackmania.io/api/download/ghost/')
    },
    EXTERNAL_TIMEOUT_MS
  )
})
