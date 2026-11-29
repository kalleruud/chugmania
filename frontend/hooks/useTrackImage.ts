import { trackImageUrl, type Track } from '@common/models/track'
import { useState } from 'react'

export function useTrackImage(
  track: Pick<Track, 'game' | 'platform' | 'uid' | 'mapId'> | null | undefined
) {
  const imageUrl = track ? trackImageUrl(track) : undefined
  const [failedImageUrl, setFailedImageUrl] = useState<string>()

  return {
    imageUrl: imageUrl === failedImageUrl ? undefined : imageUrl,
    onError: () => setFailedImageUrl(imageUrl),
  }
}
