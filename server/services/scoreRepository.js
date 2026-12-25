// All SQL uses $1-style parameters. Never build a query by joining player input into it.

export async function getLeaderboard(pool, mode) {
  const { rows } = await pool.query(
    `SELECT id::text AS id, player_name AS "playerName", score, takedowns, headshots, deaths,
            shots_fired AS "shotsFired", shots_hit AS "shotsHit", created_at AS "createdAt"
     FROM match_scores
     WHERE mode = $1
     ORDER BY score DESC, created_at ASC, id ASC
     LIMIT 20`,
    [mode],
  );
  return rows;
}

export async function saveMatchResult(pool, result) {
  // A match can only be saved once, so pressing "Save" again after a lost reply is harmless.
  await pool.query(
    `INSERT INTO match_scores
       (match_id, player_name, mode, won, score, takedowns, headshots, deaths, shots_fired, shots_hit)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (match_id) DO NOTHING`,
    [
      result.matchId,
      result.playerName,
      result.mode,
      result.won,
      result.score,
      result.takedowns,
      result.headshots,
      result.deaths,
      result.shotsFired,
      result.shotsHit,
    ],
  );
  const { rows } = await pool.query(
    `SELECT saved.score,
            (SELECT count(*)::int + 1 FROM match_scores other
             WHERE other.mode = saved.mode
               AND (other.score > saved.score
                    OR (other.score = saved.score
                        AND (other.created_at, other.id) < (saved.created_at, saved.id)))) AS rank
     FROM match_scores saved
     WHERE saved.match_id = $1`,
    [result.matchId],
  );
  return rows[0];
}
