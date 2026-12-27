import { MATCH_STAGE_CODES, type MatchStage } from '@common/models/match'
import { z } from 'zod'

export const matchStage = z.custom<MatchStage>(value => {
  if (typeof value !== 'string') return false
  if (Object.hasOwn(MATCH_STAGE_CODES, value)) return true
  if (!/^round_[1-9]\d*$/.test(value)) return false
  const size = Number(value.slice(6))
  return (
    Number.isSafeInteger(size) &&
    size >= 32 &&
    Number.isInteger(Math.log2(size))
  )
})
