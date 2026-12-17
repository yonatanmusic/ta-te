-- Add authenticated encryption and keyed lookup for email addresses.
-- Existing values are retained for a staged application-level encryption pass.
ALTER TABLE players ADD COLUMN email_ciphertext TEXT;
ALTER TABLE players ADD COLUMN email_lookup_hash TEXT;
ALTER TABLE players ADD COLUMN email_key_version INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS players_email_lookup_hash_unique
  ON players(email_lookup_hash) WHERE email_lookup_hash IS NOT NULL;

-- Rebuild challenges with a nullable legacy email column so plaintext can be
-- cleared after the application has encrypted every existing challenge.
ALTER TABLE email_challenges RENAME TO email_challenges_legacy;
CREATE TABLE email_challenges (
  token_hash TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  email TEXT COLLATE NOCASE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify', 'recovery')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  email_ciphertext TEXT,
  email_lookup_hash TEXT,
  email_key_version INTEGER
);
INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at,created_at)
  SELECT token_hash,player_id,email,purpose,expires_at,created_at FROM email_challenges_legacy;
DROP TABLE email_challenges_legacy;
CREATE INDEX IF NOT EXISTS email_challenges_player_idx ON email_challenges(player_id);
CREATE INDEX IF NOT EXISTS email_challenges_lookup_hash_idx ON email_challenges(email_lookup_hash);
