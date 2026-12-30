import type { Tone } from '@/lib/race-progress'

export const toneText: Record<Tone, string> = {
  best: 'text-purple-400',
  personal: 'text-green-400',
  regular: 'text-yellow-400',
  open: 'text-white',
}

export const toneBackground: Record<Tone, string> = {
  best: 'bg-purple-400',
  personal: 'bg-green-400',
  regular: 'bg-yellow-400',
  open: 'bg-white',
}
