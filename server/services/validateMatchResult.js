import { MODES, calculateScore, isValidPlayerName } from '../../shared/matchRules.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COUNTS = ['takedowns', 'headshots', 'deaths', 'shotsFired', 'shotsHit'];

export const isMode = (mode) => typeof mode === 'string' && Object.hasOwn(MODES, mode);

// Returns { value } when the result is possible under the match rules, or { error }.
// The score is calculated here and never taken from the browser.
export function validateMatchResult(body) {
  if (typeof body !== 'object' || body === null) return { error: 'Send a JSON object.' };

  const { matchId, playerName, mode, won = null } = body;
  if (typeof matchId !== 'string' || !UUID_PATTERN.test(matchId)) return { error: 'Invalid match ID.' };
  if (!isMode(mode)) return { error: 'Unknown game mode.' };
  if (won !== null && typeof won !== 'boolean') return { error: 'Invalid match result.' };
  if (!isValidPlayerName(playerName)) {
    return { error: 'Use 2 to 24 letters, numbers, spaces, _ or - for the name.' };
  }

  for (const key of COUNTS) {
    if (!Number.isInteger(body[key]) || body[key] < 0) return { error: `Invalid value for ${key}.` };
  }
  const { takedowns, headshots, deaths, shotsFired, shotsHit } = body;
  const { scoreLimit, maxShots, seconds } = MODES[mode];
  const possible =
    shotsFired <= maxShots &&
    shotsHit <= shotsFired &&
    takedowns <= shotsHit &&
    headshots <= takedowns &&
    deaths <= seconds &&
    (scoreLimit === null || takedowns <= scoreLimit);
  if (!possible) return { error: 'These match results are not possible.' };

  const score = calculateScore({ takedowns, headshots });
  return { value: { matchId, playerName, mode, won, takedowns, headshots, deaths, shotsFired, shotsHit, score } };
}
