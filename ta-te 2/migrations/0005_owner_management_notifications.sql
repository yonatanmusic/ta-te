-- Multiple Owner administration and per-Owner ntfy notification topics.
ALTER TABLE owner_roles ADD COLUMN granted_by TEXT REFERENCES players(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS owner_role_audit (
  id TEXT PRIMARY KEY,
  actor_player_id TEXT NOT NULL REFERENCES players(id),
  target_player_id TEXT NOT NULL REFERENCES players(id),
  action TEXT NOT NULL CHECK (action IN ('granted','revoked')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS owner_role_audit_created_idx
  ON owner_role_audit(created_at);

CREATE TABLE IF NOT EXISTS owner_notification_preferences (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  topic TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
