CREATE TABLE match_scores (
  id          BIGSERIAL PRIMARY KEY,
  match_id    UUID        NOT NULL UNIQUE,
  player_name VARCHAR(24) NOT NULL,
  score       INTEGER     NOT NULL CHECK (score >= 0),
  takedowns   INTEGER     NOT NULL CHECK (takedowns >= 0),
  headshots   INTEGER     NOT NULL CHECK (headshots BETWEEN 0 AND takedowns),
  shots_fired INTEGER     NOT NULL CHECK (shots_fired >= 0),
  shots_hit   INTEGER     NOT NULL CHECK (shots_hit BETWEEN 0 AND shots_fired),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Matches the leaderboard's sort order: best score first, earliest wins ties.
CREATE INDEX match_scores_ranking_idx ON match_scores (score DESC, created_at ASC, id ASC);
