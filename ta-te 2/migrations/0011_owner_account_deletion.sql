-- Short-lived, owner-bound challenges for deliberate account deletion.
CREATE TABLE IF NOT EXISTS owner_account_deletion_challenges (
  token_hash TEXT PRIMARY KEY,
  actor_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  target_player_id TEXT NOT NULL,
  target_username TEXT NOT NULL COLLATE NOCASE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS owner_account_deletion_challenges_expiry_idx
  ON owner_account_deletion_challenges(expires_at);
