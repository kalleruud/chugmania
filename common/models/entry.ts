export const entryStatuses = [
  'planned',
  'in_progress',
  'draft',
  'completed',
  'cancelled',
] as const

export type EntryStatus = (typeof entryStatuses)[number]
