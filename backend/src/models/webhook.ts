import { isRecord } from '@common/utils/utils'
import type { Event, PlayerCheckpointEvent } from './webhook.generated'

export function isWebhookEvent(value: unknown): value is Event {
  return (
    isRecord(value) &&
    typeof value.type === 'string' &&
    [
      'start',
      'end',
      'first_throttle',
      'checkpoint',
      'lap',
      'respawn',
      'finish',
    ].includes(value.type) &&
    typeof value.schemaVersion === 'string' &&
    typeof value.eventId === 'string' &&
    typeof value.sequence === 'number' &&
    Number.isSafeInteger(value.sequence) &&
    value.sequence >= 0 &&
    typeof value.occurredAt === 'string' &&
    typeof value.durationMs === 'number' &&
    Number.isSafeInteger(value.durationMs) &&
    value.durationMs >= 0 &&
    isRecord(value.game) &&
    typeof value.game.gameId === 'string' &&
    typeof value.game.totalPlayers === 'number' &&
    isRecord(value.source)
  )
}

export type ReceivedEvent = { event: Event; receivedAt: number }

export type PlayerEvent = Extract<Event, { player: unknown }>

export function getPlayerEvents(
  events: Event[],
  playerIndex: number
): PlayerEvent[] {
  return events
    .filter(event => event.type !== 'start' && event.type !== 'end')
    .filter(event => event.player.playerIndex === playerIndex)
}

export function isCrossing(event: Event): event is PlayerCheckpointEvent {
  return (
    event.type === 'checkpoint' ||
    event.type === 'lap' ||
    event.type === 'finish'
  )
}

export function isTimedFinish(event: Event): event is PlayerCheckpointEvent {
  return event.type === 'finish' && event.durationMs > 0
}

export function isSkip(event: Event): boolean {
  return event.type === 'finish' && event.durationMs === 0
}

export function hasOnlySkippedFinishes(events: Event[]): boolean {
  return events.some(isSkip) && !events.some(isTimedFinish)
}

// Expects `events` in sequence order, which is how captures are read.
export function firstFinish(
  events: Event[],
  playerIndex: number
): PlayerCheckpointEvent | undefined {
  return events
    .filter(isTimedFinish)
    .find(event => event.player.playerIndex === playerIndex)
}
