import type { Match } from './match'
import type { EventReq } from './socket.io'
import type { TimeEntry } from './timeEntry'

export type EntryRef = NonNullable<EventReq<'set_active_entry'>['entry']>
export type EntryKind = EntryRef['kind']
export type ActiveEntryOverrides = Partial<Record<string, EntryRef>>

export type ActiveSource = 'override' | 'webhook' | 'tournament' | 'session'

export type QueuedEntry =
  | { kind: 'match'; entry: Match; source: ActiveSource }
  | { kind: 'timeEntry'; entry: TimeEntry; source: ActiveSource }
