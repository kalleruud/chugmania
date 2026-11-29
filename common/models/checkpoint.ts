export type CheckpointType = 'checkpoint' | 'lap' | 'finish'

export type Checkpoint = {
  type: CheckpointType
  index: number
  lap: number
  lapIndex: number
  durationMs: number
  splitMs: number
}
