import { createContext } from 'react'

export const HighlightedPlayerContext = createContext<{
  player: string | null
  setPlayer: (player: string | null) => void
}>({ player: null, setPlayer: () => undefined })
