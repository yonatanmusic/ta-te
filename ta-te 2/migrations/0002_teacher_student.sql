-- Teacher permissions and explicit, student-approved teacher relationships.
-- Teacher privileges are granted by the site owner; ordinary registration never grants them.

CREATE TABLE IF NOT EXISTS teacher_roles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  granted_by TEXT REFERENCES players(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS teacher_student_links (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_at TEXT,
  CHECK (teacher_id <> student_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS teacher_student_active_unique
  ON teacher_student_links(teacher_id, student_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS teacher_student_teacher_idx
  ON teacher_student_links(teacher_id, revoked_at);
CREATE INDEX IF NOT EXISTS teacher_student_student_idx
  ON teacher_student_links(student_id, revoked_at);

CREATE TABLE IF NOT EXISTS teacher_link_requests (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  invite_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  decided_at TEXT,
  CHECK (teacher_id <> student_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS teacher_link_pending_unique
  ON teacher_link_requests(teacher_id, student_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS teacher_link_student_status_idx
  ON teacher_link_requests(student_id, status, created_at);
CREATE INDEX IF NOT EXISTS teacher_link_teacher_status_idx
  ON teacher_link_requests(teacher_id, status, created_at);

CREATE TABLE IF NOT EXISTS teacher_invites (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  redeemed_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  redeemed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS teacher_invites_teacher_idx
  ON teacher_invites(teacher_id, created_at);
