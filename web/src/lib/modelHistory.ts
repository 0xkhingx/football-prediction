/** Walk-forward log-loss per test season (lower is better).
 *  served/xgb: experiments/results_elo.json (stage 3, blend+temperature vs XGBoost alone);
 *  bookmaker: normalised Bet365 implied probabilities on the same season's matches.
 *  Regenerate with the snippet in the model-page commit if the experiment is re-run. */
export const MODEL_HISTORY = [
  {
    "season": "20/21",
    "served": 0.9973,
    "xgb": 1.0003,
    "bookmaker": 0.9825,
    "matches": 1826,
    "odds_rows": 1822
  },
  {
    "season": "21/22",
    "served": 0.9938,
    "xgb": 0.9979,
    "bookmaker": 0.9772,
    "matches": 1826,
    "odds_rows": 1825
  },
  {
    "season": "22/23",
    "served": 0.9888,
    "xgb": 0.99,
    "bookmaker": 0.9789,
    "matches": 1826,
    "odds_rows": 1826
  },
  {
    "season": "23/24",
    "served": 0.9784,
    "xgb": 0.983,
    "bookmaker": 0.9548,
    "matches": 1752,
    "odds_rows": 1752
  },
  {
    "season": "24/25",
    "served": 0.9839,
    "xgb": 0.9853,
    "bookmaker": 0.9647,
    "matches": 1752,
    "odds_rows": 1752
  },
  {
    "season": "25/26",
    "served": 0.9923,
    "xgb": 0.9957,
    "bookmaker": 0.979,
    "matches": 1752,
    "odds_rows": 1752
  }
] as const;
