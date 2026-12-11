export const MIN_CHUG_MS = 100

export type CheckpointType = 'start' | 'chug' | 'checkpoint' | 'lap' | 'finish'

export type Checkpoint = {
  type: CheckpointType
  index: number
  lap: number
  lapIndex: number
  durationMs: number
  splitMs: number
  occurredAt: number
}
