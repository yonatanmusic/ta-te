-- Track in-flight recording uploads so quota checks remain atomic under concurrency.
-- Reservations are retained until the object is finalized or scheduled cleanup confirms deletion.
CREATE TABLE IF NOT EXISTS recording_upload_reservations (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL,
  class_id TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 20971520),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recording_upload_reservations_student_created
  ON recording_upload_reservations(student_id, created_at);

CREATE INDEX IF NOT EXISTS idx_recording_upload_reservations_expiry
  ON recording_upload_reservations(expires_at);
