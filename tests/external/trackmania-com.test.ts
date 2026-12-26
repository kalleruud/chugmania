import { describe, expect, test } from 'bun:test'
import { EXTERNAL_TIMEOUT_MS, importTrack } from './utils'

describe('trackmania.com', () => {
  test(
    'imports a track by looking up its uid',
    async () => {
      const track = await importTrack(
        'https://www.trackmania.com/tracks/a22v0nplKvkZ7pRNLYekEz4C14m'
      )

      expect(track).toMatchObject({
        game: 'next',
        uid: 'a22v0nplKvkZ7pRNLYekEz4C14m',
        name: 'Mount Stratos',
        author: 'Laku27',
        authorId: '55340',
        authorMedalMs: 56531,
        bronzeMedalMs: 85000,
        isLaps: false,
      })
    },
    EXTERNAL_TIMEOUT_MS
  )
})
