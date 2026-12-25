import { trackImageUrl, type Track } from '@common/models/track'
import { describe, expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { createTracks } from '../utils'
import { EXTERNAL_TIMEOUT_MS } from './utils'

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff]

type ImageTrack = Pick<Track, 'game' | 'platform' | 'uid' | 'mapId'>

const cases: [string, ImageTrack][] = [
  [
    'Nadeo thumbnail for a Next track',
    {
      game: 'next',
      platform: 'pc',
      uid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
      mapId: 'b59b8cec-ae03-4173-bbc8-b0caf49a32bc',
    },
  ],
  [
    'Turbo thumbnail for a PC custom track',
    {
      game: 'turbo',
      platform: 'pc',
      uid: 'AUwUSBPJfTIRYMUo6gKeM3Zp9ig',
      mapId: null,
    },
  ],
  [
    'Turbo thumbnail for a PS4 campaign track',
    {
      game: 'turbo',
      platform: 'ps4',
      uid: '2HfsNUIdzA2guwQNaB7iSLrfl4n',
      mapId: null,
    },
  ],
]

describe('track images', () => {
  for (const [name, track] of cases)
    test(
      name,
      async () => {
        const [stored] = await createTracks(1, track)
        const url = trackImageUrl(stored)
        assert(url)

        const response = await fetch(url, {
          headers: { 'User-Agent': 'chugmania' },
        })

        const bytes = new Uint8Array(await response.arrayBuffer())

        expect(response.status).toBe(200)
        expect([...bytes.subarray(0, 3)]).toEqual(JPEG_SIGNATURE)
      },
      EXTERNAL_TIMEOUT_MS
    )
})
