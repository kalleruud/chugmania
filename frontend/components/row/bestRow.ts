import type { BestKind } from '@common/utils/bests'

const rowClassNames: Record<BestKind, string> = {
  global:
    'relative before:absolute before:inset-y-0 before:left-0 before:w-1 motion-safe:before:animate-pulse before:rounded-l-sm before:bg-global-best',
  personal:
    'relative before:absolute before:inset-y-0 before:left-0 before:w-1 before:rounded-l-sm before:bg-personal-best',
}

export function bestRowClassName(kind: BestKind | undefined) {
  return kind ? rowClassNames[kind] : undefined
}
