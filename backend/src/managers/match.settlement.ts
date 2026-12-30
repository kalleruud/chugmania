import type { EditMatchRequest, Match } from '@common/models/match'
import WebhookManager, { type RecordedTimes } from './webhook.manager'

function settledTime(
  { finish, intermediate }: RecordedTimes,
  sent: number | null | undefined,
  saved: number | null
): number | null {
  // A checkpoint time is not a result, also when an old tab sends it back.
  const isResult = (time: number) => time > 0 && !intermediate.includes(time)
  if (sent === null || (sent !== undefined && isResult(sent))) return sent
  // The first finish fills an empty time, so one that is empty is meant to be.
  return saved === null || isResult(saved) ? saved : finish
}

function decideResult(
  match: Pick<Match, 'user1' | 'user2' | 'winner'>,
  first: number | null,
  second: number | null
): Pick<Match, 'winner' | 'duration'> {
  const { user1, user2, winner } = match
  if (winner) return { winner, duration: winner === user1 ? first : second }
  if (first !== null && (second === null || first < second))
    return { winner: user1, duration: first }
  if (second !== null && (first === null || second < first))
    return { winner: user2, duration: second }
  return { winner: null, duration: null }
}

export function settleWebhookResult(
  request: EditMatchRequest,
  match: Match
): EditMatchRequest {
  // Other edits, such as a comment, leave results from older versions alone.
  const editsResult = [
    request.user1,
    request.user2,
    request.status,
    request.winner,
    request.user1DurationMs,
    request.user2DurationMs,
  ].some(value => value !== undefined)
  if (!match.webhookCapture || !editsResult) return request

  const {
    user1 = match.user1,
    user2 = match.user2,
    status = match.status,
    winner = match.winner,
  } = request
  const isDecided = status === 'completed' || !!winner
  if (!isDecided) return { ...request, duration: null }

  const [recorded1, recorded2] = WebhookManager.recordedTimes(
    match.webhookCapture
  )
  const user1DurationMs = settledTime(
    recorded1,
    request.user1DurationMs,
    match.user1DurationMs
  )
  const user2DurationMs = settledTime(
    recorded2,
    request.user2DurationMs,
    match.user2DurationMs
  )
  return {
    ...request,
    user1DurationMs,
    user2DurationMs,
    ...decideResult({ user1, user2, winner }, user1DurationMs, user2DurationMs),
  }
}
