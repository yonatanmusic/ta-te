-- Unverified addresses are claims, not proof of ownership. Allow multiple
-- pending claims so an unverified registration cannot squat on an address.
-- Only verified addresses must be unique; the verification update and this
-- index together ensure that only one account can claim a mailbox.
DROP INDEX IF EXISTS players_email_lookup_hash_unique;
CREATE UNIQUE INDEX IF NOT EXISTS players_verified_email_lookup_hash_unique
  ON players(email_lookup_hash)
  WHERE email_lookup_hash IS NOT NULL AND email_verified = 1;
