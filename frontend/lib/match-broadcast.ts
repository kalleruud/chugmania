import {
  compareSeats,
  getFastest,
  getGap,
  getRaceProgress,
  getTone,
  type Contestant,
  type Timed,
} from '@/lib/race-progress'
import loc from '@common/locale/locales'
import type { MatchBroadcast } from '@common/models/broadcast'
import type { Match } from '@common/models/match'
import type { Track } from '@common/models/track'
import { getUserFullName, type UserInfo } from '@common/models/user'
import { isInactiveFinalReset } from '@common/utils/tournament'

type Phase = 'idle' | 'running' | 'stopped' | 'finished'

export type Standing = 'leading' | 'trailing' | 'winner' | 'loser' | 'cancelled'

export type MatchContestant = Contestant & {
  firstName: string
  lastName: string
  standing: Standing | undefined
  total: Timed
}

function getContestantInputs({ match, seats }: MatchBroadcast) {
  const showsSaved = match.status === 'completed' || !match.webhookCapture
  return [
    {
      user: match.user1,
      slot: match.tournament?.slot1,
      duration: match.user1DurationMs,
      chug: (showsSaved ? match.user1ChugDurationMs : null) ?? seats[0].chug,
      seat: seats[0],
    },
    {
      user: match.user2,
      slot: match.tournament?.slot2,
      duration: match.user2DurationMs,
      chug: (showsSaved ? match.user2ChugDurationMs : null) ?? seats[1].chug,
      seat: seats[1],
    },
  ]
}

type ContestantInput = ReturnType<typeof getContestantInputs>[number]

function getNames({ user: id, slot }: ContestantInput, users: UserInfo[]) {
  const user = users.find(candidate => candidate.id === id)
  const firstName = user?.firstName ?? ''
  const lastName = user
    ? (user.lastName ?? '')
    : slot || loc.no.match.unknownUser
  return {
    name: user ? getUserFullName(user) : lastName,
    firstName,
    lastName,
    shortName: user?.shortName ?? (lastName || firstName),
  }
}

function isDecided({ status, tournament }: Match): boolean {
  return status === 'completed' || !!tournament?.awarded
}

function isAborted({ match, seats, ended, pending }: MatchBroadcast): boolean {
  if (!ended || pending) return false
  if (match.status === 'draft' || match.status === 'cancelled') return false
  const hasResult =
    match.status === 'completed' &&
    (match.winner !== null ||
      match.user1DurationMs !== null ||
      match.user2DurationMs !== null)
  return !hasResult && seats.every(({ finish }) => finish === null)
}

function getPhase({ match, seats, running, ended }: MatchBroadcast): Phase {
  if (isDecided(match) || seats.some(({ finish }) => finish !== null))
    return 'finished'
  if (match.status === 'cancelled') return 'idle'
  if (running) return 'running'
  return ended ? 'stopped' : 'idle'
}

function getWinner({ match, seats }: MatchBroadcast): number | undefined {
  if (isDecided(match)) {
    if (match.winner === null) return undefined
    const winner = [match.user1, match.user2].indexOf(match.winner)
    return winner < 0 ? undefined : winner
  }
  const finished = seats.flatMap(({ finish }, i) => (finish === null ? [] : i))
  return finished.length === 1 ? finished[0] : undefined
}

function getLeader({ seats }: MatchBroadcast): number | undefined {
  const order = compareSeats(seats[0], seats[1])
  if (order === 0) return undefined
  return order < 0 ? 0 : 1
}

function getTotal(
  match: Match,
  { duration, seat: { finish } }: ContestantInput,
  standing: Standing | undefined
): number | null {
  if (standing === 'winner')
    return duration ?? (isDecided(match) ? match.duration : finish)
  if (standing === 'loser') return null
  if (match.status === 'completed') return duration
  if (finish !== null) return finish
  const isTimedByHand = match.status !== 'cancelled' && !match.webhookCapture
  return isTimedByHand ? duration : null
}

function getStatusLabel(
  match: Match,
  phase: Phase,
  isNow: boolean,
  aborted: boolean
): string {
  if (aborted) return loc.no.broadcast.aborted
  if (match.tournament?.awarded) return loc.no.tournament.awarded
  if (match.status === 'draft') return loc.no.common.status.draft
  if (match.status === 'planned' && isInactiveFinalReset(match))
    return loc.no.tournament.conditional
  if (match.status === 'planned' && isNow) return loc.no.activeEntry.ready
  return loc.no.common.status[phase === 'finished' ? 'completed' : match.status]
}

type MatchRace = {
  statusLabel: string
  isInProgress: boolean
  isRunning: boolean
  clock: number | undefined
  gap: number
  contestants: MatchContestant[]
}

type MatchContext = {
  users: UserInfo[]
  track: Track | undefined
  isNow: boolean
}

export function getMatchRace(
  broadcast: MatchBroadcast,
  { users, track, isNow }: MatchContext
): MatchRace {
  const { match, seats, elapsed } = broadcast
  const inputs = getContestantInputs(broadcast)
  const phase = getPhase(broadcast)
  const aborted = isAborted(broadcast)
  const hasClock = phase === 'running' || phase === 'stopped'
  const winner = getWinner(broadcast)
  const leader = hasClock ? getLeader(broadcast) : undefined

  function getStanding(index: number): Standing | undefined {
    if (winner !== undefined) return index === winner ? 'winner' : 'loser'
    if (leader !== undefined) return index === leader ? 'leading' : 'trailing'
    return match.status === 'cancelled' ? 'cancelled' : undefined
  }

  const standings = inputs.map((_, index) => getStanding(index))
  const totals = inputs.map((input, index) =>
    getTotal(match, input, standings[index])
  )
  // Imported matches can hold 0 for a missing time.
  const fastestTotal = getFastest(
    totals.map(total => (total === 0 ? null : total))
  )
  const progress = getRaceProgress(broadcast, {
    track,
    hasClock,
    chugs: inputs.map(({ chug }) => chug),
  })

  return {
    statusLabel: getStatusLabel(match, phase, isNow, aborted),
    isInProgress:
      match.status === 'in_progress' && phase !== 'finished' && !aborted,
    isRunning: phase === 'running',
    clock: hasClock ? elapsed : undefined,
    gap:
      leader !== undefined
        ? getGap(seats[leader], seats[1 - leader], elapsed)
        : 0,
    contestants: inputs.map((input, index) => ({
      ...getNames(input, users),
      standing: standings[index],
      total: {
        duration: totals[index],
        tone: getTone(totals[index], fastestTotal),
      },
      progress: progress[index],
    })),
  }
}
