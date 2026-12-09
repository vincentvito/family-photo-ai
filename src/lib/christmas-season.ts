const DAY_MS = 24 * 60 * 60 * 1000;

/** First day (UTC) the homepage switches to its Christmas-card edition. */
const SEASON_START_MONTH = 10; // November (0-indexed)
const SEASON_START_DAY = 1;

/**
 * Days left until Christmas Day while the Christmas-card season is on
 * (1 November – 25 December, UTC). Returns `null` outside the season so the
 * homepage can fall back to its year-round edition.
 */
export function daysUntilChristmas(now: Date): number | null {
  const year = now.getUTCFullYear();
  const today = Date.UTC(year, now.getUTCMonth(), now.getUTCDate());
  const seasonStart = Date.UTC(year, SEASON_START_MONTH, SEASON_START_DAY);
  const christmas = Date.UTC(year, 11, 25);

  if (today < seasonStart || today > christmas) return null;
  return Math.round((christmas - today) / DAY_MS);
}
