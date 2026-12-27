import { tryCatchAsync } from '@common/utils/try-catch'
import { z } from 'zod'

export async function fetchNextMapId(uid: string): Promise<string | null> {
  const { data: response, error } = await tryCatchAsync(
    fetch(`https://trackmania.io/api/map/${encodeURIComponent(uid)}`, {
      headers: { 'User-Agent': 'chugmania' },
    })
  )
  if (error || !response.ok) return null

  const { data: map } = await tryCatchAsync<unknown>(response.json())
  return z.object({ mapId: z.string() }).safeParse(map).data?.mapId ?? null
}
