import { describe, expect, test } from 'bun:test'
import { EXTERNAL_TIMEOUT_MS, generateMinimap } from './utils'

describe('tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com', () => {
  test(
    'draws a custom track minimap from the ghost in its map file',
    async () => {
      const { sourceUrl, sectors } = await generateMinimap({
        name: '022',
        game: 'turbo',
        platform: 'pc',
        level: 'custom',
        uid: 'AUwUSBPJfTIRYMUo6gKeM3Zp9ig',
      })

      expect(sourceUrl).toBe(
        'https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/AUwUSBPJfTIRYMUo6gKeM3Zp9ig.Map.Gbx'
      )
      expect(sectors).toBe(4)
    },
    EXTERNAL_TIMEOUT_MS
  )
})
