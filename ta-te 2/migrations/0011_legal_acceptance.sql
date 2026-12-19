-- Record the policy versions and age/parental-permission statement accepted at account creation.
CREATE TABLE IF NOT EXISTS account_legal_acceptances (
  player_id TEXT PRIMARY KEY NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  terms_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  age_or_guardian_confirmed INTEGER NOT NULL CHECK (age_or_guardian_confirmed = 1),
  accepted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
