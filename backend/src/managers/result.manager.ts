import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import type { TournamentDetails } from '@common/models/tournament'
import MatchManager from './match.manager'
import TimeEntryManager from './timeEntry.manager'
import TournamentManager from './tournament/tournament.manager'

export type Results = Readonly<{
  timeEntries: TimeEntry[]
  matches: Match[]
  tournaments: TournamentDetails[]
}>

export default class ResultManager {
  // Load after every write and rating update, then publish without awaiting.
  // Otherwise another request can publish newer results in between.
  static load(): Results {
    const tournaments = TournamentManager.getAllTournaments()
    return {
      timeEntries: TimeEntryManager.loadTimeEntries(),
      matches: MatchManager.loadMatches(tournaments),
      tournaments,
    }
  }
}
