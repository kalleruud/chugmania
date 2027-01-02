import type { Match } from '@common/models/match'
import type { EntryRowProps } from '../row/EntryRow'

export type MatchProps = EntryRowProps<Match> & {
  hideTrack?: boolean
}
