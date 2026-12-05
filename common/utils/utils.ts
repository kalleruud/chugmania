export function getRandomItem<T>(list?: T[]): T | null {
  if (!list || list.length === 0) return null
  const randomIndex = Math.floor(Math.random() * list.length)
  return list[randomIndex]
}

export function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === 'object' && data !== null
}

export function pickFields<T extends object, K extends keyof T>(
  row: T,
  keys: readonly K[]
): Pick<T, K> {
  const result = {} as Pick<T, K>
  for (const key of keys) result[key] = row[key]
  return result
}
