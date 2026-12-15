-- Per-attempt records for class assignment practice and completion analytics.
CREATE TABLE IF NOT EXISTS assignment_attempts (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL REFERENCES class_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK(stars BETWEEN 0 AND 3),
  successful INTEGER NOT NULL CHECK(successful IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS assignment_attempts_student_recent_idx
  ON assignment_attempts(student_id,created_at);
CREATE INDEX IF NOT EXISTS assignment_attempts_assignment_student_idx
  ON assignment_attempts(assignment_id,student_id,successful,created_at);
