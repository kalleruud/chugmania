import type { GapType } from '@common/models/timeEntry'
import { useState } from 'react'
export type Filter = 'best' | 'all' | 'latest'
export type View = { filter: Filter; gap: GapType; driving: boolean }
export function useView(filter: Filter = 'best') {
  return useState<View>({ filter, gap: 'interval', driving: false })
}
