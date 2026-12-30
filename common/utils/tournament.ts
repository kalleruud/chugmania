import type { MatchStage } from '../../backend/database/schema'
import loc from '../locale/locales'
import type { Match } from '../models/match'
import type { TournamentConfig } from '../models/tournament'

export function defaultTournamentConfig(
  session: string,
  owner: string
): TournamentConfig {
  return {
    session,
    owner,
    previewVisibility: 'visible',
    groupsCount: 1,
    advancementCount: 2,
    eliminationType: 'single',
    stageTracks: {},
    tieBreakerTrack: null,
  }
}

export function tournamentEnabled(config: TournamentConfig): boolean {
  return config.groupsCount > 0 || config.advancementCount > 0
}

export function needsTieBreakerTrack(config: TournamentConfig): boolean {
  return (
    config.groupsCount > 1 ||
    (config.groupsCount === 1 && config.advancementCount > 0)
  )
}

export function bracketSize(config: TournamentConfig, count: number): number {
  if (!config.advancementCount) return 0
  if (config.groupsCount) return config.groupsCount * config.advancementCount
  if (config.eliminationType === 'double') return count <= 4 ? 4 : 8
  return 2 ** Math.ceil(Math.log2(Math.max(2, count)))
}

export function tournamentProblem(
  config: TournamentConfig,
  count: number
): string | null {
  const { groupsCount, advancementCount, eliminationType } = config
  if (!tournamentEnabled(config)) return loc.no.tournament.disabled
  if (!advancementCount)
    return count < groupsCount * 2 ? loc.no.tournament.awaitingSignups : null
  const qualifiers = groupsCount * advancementCount
  if (
    qualifiers &&
    (qualifiers < 2 || !Number.isInteger(Math.log2(qualifiers)))
  )
    return loc.no.tournament.invalidQualifiers
  if (eliminationType === 'double') {
    const players = groupsCount ? qualifiers : count
    if (players !== 4 && players !== 8) return loc.no.tournament.doubleSize
  }
  const minimum = groupsCount ? Math.max(4, qualifiers) : 2
  return count < minimum ? loc.no.tournament.awaitingSignups : null
}

export function upperStage(size: number): MatchStage {
  if (size === 2) return 'final'
  if (size === 4) return 'semi'
  if (size === 8) return 'quarter'
  if (size === 16) return 'eight'
  return `round_${size}`
}

export function stageName(stage: MatchStage | null): string {
  if (!stage) return ''
  if (stage.startsWith('round_')) return `${stage.slice(6)}-delsrunde`
  return loc.no.match.stage[stage]
}

export function firstPendingMatch(matches: Match[]): Match | undefined {
  return matches.find(isPendingMatch)
}

export function pendingMatches(matches: Match[]): Match[] {
  return matches.filter(isPendingMatch)
}

function isPendingMatch(match: Match) {
  return (
    !match.deletedAt &&
    match.status === 'planned' &&
    !isInactiveFinalReset(match)
  )
}

export function isInactiveFinalReset(
  match: Pick<Match, 'stage' | 'user1' | 'user2'>
): boolean {
  return match.stage === 'grand_final_reset' && (!match.user1 || !match.user2)
}

export function getTournamentStages(
  config: TournamentConfig,
  playerCount: number
): MatchStage[] {
  const stages: MatchStage[] = []
  if (config.groupsCount) stages.push('group')
  const advancers = bracketSize(config, playerCount)
  if (advancers < 2 || !Number.isInteger(Math.log2(advancers))) return stages
  for (let size = advancers; size >= 2; size /= 2) stages.push(upperStage(size))
  if (config.eliminationType === 'double') {
    if (advancers === 8) stages.push('loser_quarter')
    stages.push('loser_semi', 'loser_final', 'grand_final', 'grand_final_reset')
  }
  return stages
}
