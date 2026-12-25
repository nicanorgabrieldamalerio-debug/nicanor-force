-- Scores saved before this update came from the training range.
ALTER TABLE match_scores
  ADD COLUMN mode   VARCHAR(16) NOT NULL DEFAULT 'range' CHECK (mode IN ('team', 'range')),
  ADD COLUMN deaths INTEGER     NOT NULL DEFAULT 0 CHECK (deaths >= 0),
  ADD COLUMN won    BOOLEAN;

ALTER TABLE match_scores ALTER COLUMN mode DROP DEFAULT;

DROP INDEX match_scores_ranking_idx;
CREATE INDEX match_scores_ranking_idx ON match_scores (mode, score DESC, created_at ASC, id ASC);
