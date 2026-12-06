// Rating System Constants
export const RATING_CONSTANTS = {
  INITIAL_RATING: 1500,
  NO_DATA_RATING: 600,

  // Penalty for high deviation, prevents players with few entries from dominating the rankings
  DEVIATION_PENALTY: 2,

  // Weighting match vs. laptime ratings
  MATCH_WEIGHT: 2 / 3,

  // Caps match odds at 1.01 and 100.00
  MIN_WIN_PROBABILITY: 0.01,
}
