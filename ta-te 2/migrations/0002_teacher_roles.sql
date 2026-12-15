-- Teacher permissions are an owner-granted capability, not a separate account type.
CREATE TABLE IF NOT EXISTS teacher_roles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  granted_by TEXT REFERENCES players(id) ON DELETE SET NULL
);
