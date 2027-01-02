export type Ranking = {
  user: string
  sessionChanges: Record<string, number>
  ranking: number
  recentChange: number | null
  totalRating: number
  matchRating: number
  trackRating: number
}
