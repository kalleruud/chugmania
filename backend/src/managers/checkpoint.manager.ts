import {
  MIN_CHUG_MS,
  type Checkpoint,
  type CheckpointType,
} from '@common/models/checkpoint'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import WebhookSource from '../../database/sources/webhook.source'

type CheckpointEvent = ReturnType<
  typeof WebhookSource.getCheckpointEvents
>[number]

function checkpointType(
  event: CheckpointEvent,
  checkpoints: Checkpoint[]
): CheckpointType | undefined {
  switch (event.type) {
    case 'first_throttle':
      return event.durationMs >= MIN_CHUG_MS &&
        checkpoints.every(c => c.type === 'start')
        ? 'chug'
        : undefined
    case 'checkpoint':
    case 'lap':
    case 'finish':
      return event.type
    default:
      return undefined
  }
}

export default class CheckpointManager {
  private static byCapture(): Map<string, Checkpoint[][]> {
    const captures = new Map<string, Checkpoint[][]>()
    for (const event of WebhookSource.getCheckpointEvents()) {
      if (event.type === 'start') {
        const start: Checkpoint = {
          type: 'start',
          index: 0,
          lap: 1,
          lapIndex: 0,
          durationMs: 0,
          splitMs: 0,
          occurredAt: event.occurredAt.getTime(),
        }
        const players = captures.get(event.capture) ?? []
        captures.set(
          event.capture,
          Array.from({ length: event.totalPlayers }, (_, i) => [
            start,
            ...(players[i] ?? []),
          ])
        )
        continue
      }
      const players = captures.get(event.capture) ?? []
      const checkpoints = players[event.player] ?? []
      const type = checkpointType(event, checkpoints)
      if (!type) continue
      const previous = checkpoints.at(-1)?.durationMs ?? 0
      checkpoints.push({
        type,
        index: event.index ?? 0,
        lap: event.lap ?? 1,
        lapIndex: event.lapIndex ?? 0,
        durationMs: event.durationMs,
        splitMs: event.durationMs - previous,
        occurredAt: event.occurredAt.getTime(),
      })
      players[event.player] = checkpoints
      captures.set(event.capture, players)
    }
    return captures
  }

  static forTimeEntries(rows: TimeEntry[]): TimeEntry[] {
    const captures = this.byCapture()
    return rows.map(row =>
      row.webhookCapture
        ? {
            ...row,
            checkpoints: captures.get(row.webhookCapture)?.[0] ?? [],
          }
        : row
    )
  }

  static forMatches(rows: Match[]): Match[] {
    const captures = this.byCapture()
    return rows.map(row => {
      if (!row.webhookCapture) return row
      const players = captures.get(row.webhookCapture)
      return {
        ...row,
        user1Checkpoints: players?.[0] ?? [],
        user2Checkpoints: players?.[1] ?? [],
      }
    })
  }
}
