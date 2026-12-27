import type * as schema from '../../backend/database/schema'
import type { SuccessResponse } from './socket.io'

export const csvTables = [
  'tournaments',
  'tournamentStages',
  'tournamentGroups',
  'tournamentPlayers',
  'tournamentMatches',
  'tournamentMatchSlots',
  'sessionSignups',
  'sessionDateVotes',
  'sessions',
  'timeEntries',
  'tracks',
  'trackMetadata',
  'users',
  'matches',
] satisfies (keyof typeof schema)[]
export type CsvTable = (typeof csvTables)[number]

export type ImportCsvResponse = SuccessResponse & {
  created: number
  updated: number
}

export type ExportCsvResponse = SuccessResponse & {
  csv: string
}
