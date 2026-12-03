import type { BestKind } from '@common/utils/bests'

const rowClassNames: Record<BestKind, string> = {
  global:
    'bg-global-best/15 ring-1 ring-global-best ring-inset hover:bg-global-best/25',
  personal:
    'bg-personal-best/15 ring-1 ring-personal-best ring-inset hover:bg-personal-best/25',
}

export function bestRowClassName(kind: BestKind | undefined) {
  return kind ? rowClassNames[kind] : undefined
}
