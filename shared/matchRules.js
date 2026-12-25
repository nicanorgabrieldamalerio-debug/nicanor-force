// Rules used by BOTH the game and the API, so the two can never disagree.

export const POINTS_PER_TAKEDOWN = 100;
export const HEADSHOT_BONUS = 50;

// maxShots only has to be high enough that no honest player can reach it.
export const MODES = {
  team: { name: '5v5 Team Deathmatch', seconds: 300, scoreLimit: 40, maxShots: 5000 },
  range: { name: 'Training Range', seconds: 90, scoreLimit: null, maxShots: 1500 },
};

export function calculateScore({ takedowns, headshots }) {
  return takedowns * POINTS_PER_TAKEDOWN + headshots * HEADSHOT_BONUS;
}

// 2 to 24 characters: letters from any language, numbers, spaces, _ and -
const NAME_PATTERN = /^[\p{L}\p{M}\p{N} _-]{2,24}$/u;

export function isValidPlayerName(name) {
  return typeof name === 'string' && name === name.trim() && NAME_PATTERN.test(name);
}
