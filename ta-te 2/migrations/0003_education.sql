-- Owner-controlled teacher applications, class membership, and rhythm assignments.
CREATE TABLE IF NOT EXISTS owner_roles (
  player_id TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS teacher_applications (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT,
  decided_by TEXT REFERENCES players(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS teacher_application_pending_unique
  ON teacher_applications(player_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS teacher_application_owner_queue
  ON teacher_applications(status, created_at);

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  join_code_hash TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES players(id),
  is_open INTEGER NOT NULL DEFAULT 1 CHECK (is_open IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS class_teachers (
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('pending','active')),
  invited_by TEXT REFERENCES players(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(class_id, teacher_id)
);
CREATE INDEX IF NOT EXISTS class_teachers_teacher_idx ON class_teachers(teacher_id,status);

CREATE TABLE IF NOT EXISTS class_memberships (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','declined','cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS class_membership_pending_unique
  ON class_memberships(class_id,student_id) WHERE status='pending';
CREATE UNIQUE INDEX IF NOT EXISTS class_membership_active_unique
  ON class_memberships(class_id,student_id) WHERE status='active';
CREATE INDEX IF NOT EXISTS class_membership_student_idx ON class_memberships(student_id,status);
CREATE INDEX IF NOT EXISTS class_membership_class_idx ON class_memberships(class_id,status,created_at);

CREATE TABLE IF NOT EXISTS class_assignments (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES players(id),
  title TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  meter TEXT NOT NULL,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 8),
  bars INTEGER NOT NULL CHECK(bars IN (1,2,4)),
  bpm INTEGER NOT NULL CHECK(bpm BETWEEN 40 AND 180),
  pattern_json TEXT NOT NULL,
  target_successes INTEGER NOT NULL DEFAULT 3 CHECK(target_successes BETWEEN 1 AND 20),
  due_at TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS class_assignments_class_idx ON class_assignments(class_id,active,created_at);
CREATE TABLE IF NOT EXISTS assignment_progress (
  assignment_id TEXT NOT NULL REFERENCES class_assignments(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  successful_attempts INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY(assignment_id,student_id)
);

CREATE TABLE IF NOT EXISTS class_teacher_invites (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  invited_teacher_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES players(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  decided_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS class_teacher_invite_pending_unique
  ON class_teacher_invites(class_id,invited_teacher_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS class_teacher_invites_recipient_idx
  ON class_teacher_invites(invited_teacher_id,status,created_at);
