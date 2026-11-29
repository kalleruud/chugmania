import type { Checkpoint } from '@common/models/checkpoint'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import WebhookSource from '../../database/sources/webhook.source'

export default class CheckpointManager {
  private static byCapture(): Map<string, Checkpoint[][]> {
    const captures = new Map<string, Checkpoint[][]>()
    for (const event of WebhookSource.getCheckpointEvents()) {
      const players = captures.get(event.capture) ?? []
      const checkpoints = players[event.player] ?? []
      const previous = checkpoints.at(-1)?.durationMs ?? 0
      checkpoints.push({
        type: event.type,
        index: event.index,
        lap: event.lap,
        lapIndex: event.lapIndex,
        durationMs: event.durationMs,
        splitMs: event.durationMs - previous,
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
