import { isMode, validateMatchResult } from '../services/validateMatchResult.js';
import { getLeaderboard, saveMatchResult } from '../services/scoreRepository.js';

// Express 5 forwards errors from async handlers to the error middleware.
export function scoresController(pool) {
  return {
    async leaderboard(req, res) {
      const mode = req.query.mode ?? 'team';
      if (!isMode(mode)) return res.status(400).json({ error: 'Unknown game mode.' });
      return res.json({ scores: await getLeaderboard(pool, mode) });
    },

    async save(req, res) {
      const { value, error } = validateMatchResult(req.body);
      if (error) return res.status(400).json({ error });
      return res.status(201).json(await saveMatchResult(pool, value));
    },
  };
}
