import type { EntryKind } from '@common/models/activeEntry'

export function entryPath(kind: EntryKind, id: string): string {
  const base = kind === 'match' ? '/matches/' : '/time-entries/'
  return base + encodeURIComponent(id)
}
