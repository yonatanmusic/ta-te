-- Record every successful stage completion so dashboards can chart real progress over time.
CREATE TABLE IF NOT EXISTS stage_progress_events (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  stage_id INTEGER NOT NULL CHECK(stage_id BETWEEN 1 AND 30),
  stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 3),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS stage_progress_events_player_time_idx
  ON stage_progress_events(player_id, created_at);
CREATE INDEX IF NOT EXISTS stage_progress_events_time_idx
  ON stage_progress_events(created_at);
