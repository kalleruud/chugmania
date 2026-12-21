import loc from '@common/locale/locales'
import type { AchievementSnapshot } from '@common/models/achievement'
import type { ActiveEntryOverrides } from '@common/models/activeEntry'
import type { ApiToken } from '@common/models/apiToken'
import type { ChugTimes } from '@common/models/chugTime'
import type { Match } from '@common/models/match'
import type { Ranking } from '@common/models/ranking'
import type { SessionWithSignups } from '@common/models/session'
import type { TimeEntry } from '@common/models/timeEntry'
import type { TournamentDetails } from '@common/models/tournament'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getSessionQueue, type SessionQueue } from '@common/utils/activeEntry'
import { getBests, type Bests } from '@common/utils/bests'
import { isOngoing } from '@common/utils/date'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { useConnection } from './ConnectionContext'

type DataContextType = {
  applyTournamentDetails: (
    details: TournamentDetails | null,
    session: string
  ) => void
  activeEntryQueues: Map<string, SessionQueue>
  apiTokens: ApiToken[] | undefined
} & (
  | {
      isLoadingData: false
      tracks: Track[]
      timeEntries: TimeEntry[]
      users: UserInfo[]
      sessions: SessionWithSignups[]
      matches: Match[]
      rankings: Ranking[]
      achievements: AchievementSnapshot
      chugTimes: ChugTimes
      tournaments: TournamentDetails[]
      bests: Bests
    }
  | {
      isLoadingData: true
      tracks?: never
      timeEntries?: never
      users?: never
      sessions?: never
      matches?: never
      rankings?: never
      achievements?: never
      chugTimes?: never
      tournaments?: never
      bests?: never
    }
)

const DataContext = createContext<DataContextType | undefined>(undefined)

/**
 * Automatically converts timestamp fields to Date objects.
 * Handles: createdAt, updatedAt, deletedAt, date
 */
function parseDates<T extends Record<string, unknown>>(obj: T): T {
  const dateFields = ['createdAt', 'updatedAt', 'deletedAt', 'date']
  const result: Record<string, unknown> = { ...obj }

  for (const field of dateFields) {
    if (typeof result[field] === 'number') {
      result[field] = new Date(result[field])
    }
  }

  return result as T
}

/**
 * Applies date parsing to an array of objects
 */
function parseDatesArray<T extends Record<string, unknown>>(arr: T[]): T[] {
  return arr.map(parseDates)
}

function parseTournament(details: TournamentDetails): TournamentDetails {
  return {
    ...details,
    matches: parseDatesArray(details.matches),
    tieBreakers: parseDatesArray(details.tieBreakers),
  }
}

export function DataProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { socket } = useConnection()
  const [tracks, setTracks] = useState<DataContextType['tracks']>(undefined)
  const [timeEntries, setTimeEntries] =
    useState<DataContextType['timeEntries']>(undefined)
  const [users, setUsers] = useState<DataContextType['users']>(undefined)
  const [sessions, setSessions] =
    useState<DataContextType['sessions']>(undefined)
  const [matches, setMatches] = useState<DataContextType['matches']>(undefined)
  const [rankings, setRankings] =
    useState<DataContextType['rankings']>(undefined)
  const [achievements, setAchievements] =
    useState<DataContextType['achievements']>(undefined)
  const [chugTimes, setChugTimes] =
    useState<DataContextType['chugTimes']>(undefined)
  const [tournaments, setTournaments] =
    useState<DataContextType['tournaments']>(undefined)
  const [activeEntryOverrides, setActiveEntryOverrides] =
    useState<ActiveEntryOverrides>({})
  const [apiTokens, setApiTokens] = useState<ApiToken[] | undefined>(undefined)

  useEffect(() => {
    if (!apiTokens) return
    const now = Date.now()
    let nextExpiry = Infinity
    for (const { expiresAt } of apiTokens) {
      if (expiresAt !== null && expiresAt > now)
        nextExpiry = Math.min(nextExpiry, expiresAt)
    }
    if (!Number.isFinite(nextExpiry)) return
    const timer = setTimeout(
      () => {
        setApiTokens(current => current?.map(token => ({ ...token })))
      },
      Math.min(nextExpiry - now, 2_147_483_647)
    )
    return () => clearTimeout(timer)
  }, [apiTokens])

  const applyTournamentDetails = useCallback(
    (details: TournamentDetails | null, session: string) => {
      setTournaments(previous => {
        if (!previous) return previous
        const remaining = previous.filter(
          tournament => tournament.config.session !== session
        )
        return details ? [...remaining, parseTournament(details)] : remaining
      })
    },
    []
  )

  useEffect(() => {
    socket.on('all_tournaments', data => {
      setTournaments(data.map(parseTournament))
    })
    socket.on('all_sessions', data => {
      setSessions(parseDatesArray(data))
    })

    socket.on('all_time_entries', data => {
      setTimeEntries(parseDatesArray(data))
    })

    socket.on('all_tracks', data => {
      setTracks(parseDatesArray(data))
    })

    socket.on('all_users', data => {
      setUsers(parseDatesArray(data))
    })

    socket.on('all_matches', data => {
      setMatches(parseDatesArray(data))
    })

    socket.on('all_rankings', data => {
      setRankings(data)
    })

    socket.on('all_achievements', data => {
      setAchievements(data)
    })

    socket.on('all_chug_times', data => {
      setChugTimes(data)
    })

    socket.on('active_entry_overrides', data => {
      setActiveEntryOverrides(data)
    })

    socket.on('api_tokens', (data, revokedByAdmin) => {
      setApiTokens(data)
      if (revokedByAdmin)
        toast.warning(loc.no.apiTokens.revokedByAdmin(revokedByAdmin))
    })

    return () => {
      socket.off('all_sessions')
      socket.off('all_time_entries')
      socket.off('all_tracks')
      socket.off('all_users')
      socket.off('all_matches')
      socket.off('all_rankings')
      socket.off('all_achievements')
      socket.off('all_chug_times')
      socket.off('all_tournaments')
      socket.off('active_entry_overrides')
      socket.off('api_tokens')
    }
  }, [])

  const activeEntryQueues = useMemo(() => {
    const queues = new Map<string, SessionQueue>()
    if (!sessions || !matches || !timeEntries || !tournaments) return queues
    for (const session of sessions.filter(isOngoing))
      queues.set(
        session.id,
        getSessionQueue(
          session.id,
          matches,
          timeEntries,
          tournaments.find(t => t.config.session === session.id),
          activeEntryOverrides[session.id]
        )
      )
    return queues
  }, [sessions, matches, timeEntries, tournaments, activeEntryOverrides])

  const bests = useMemo(
    () => (timeEntries && matches ? getBests(timeEntries, matches) : undefined),
    [timeEntries, matches]
  )

  const context = useMemo<DataContextType>(() => {
    if (
      tracks === undefined ||
      timeEntries === undefined ||
      users === undefined ||
      sessions === undefined ||
      matches === undefined ||
      rankings === undefined ||
      achievements === undefined ||
      chugTimes === undefined ||
      tournaments === undefined ||
      bests === undefined
    ) {
      return {
        isLoadingData: true,
        applyTournamentDetails,
        activeEntryQueues,
        apiTokens,
      }
    }
    return {
      isLoadingData: false,
      applyTournamentDetails,
      activeEntryQueues,
      apiTokens,
      timeEntries,
      sessions,
      tracks,
      users,
      matches,
      rankings,
      achievements,
      chugTimes,
      tournaments,
      bests,
    }
  }, [
    tracks,
    timeEntries,
    users,
    sessions,
    matches,
    rankings,
    achievements,
    chugTimes,
    tournaments,
    bests,
    applyTournamentDetails,
    activeEntryQueues,
    apiTokens,
  ])

  return <DataContext.Provider value={context}>{children}</DataContext.Provider>
}

export const useData = () => {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData must be used inside DataProvider')
  return context
}
