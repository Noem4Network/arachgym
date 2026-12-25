-- ArachGym Multi-Tenant Coaching Platform SQL Schema
-- Automatically applied by api/coaching-db-sql.js on startup (SQLite via node:sqlite).
-- Uses CREATE TABLE IF NOT EXISTS so existing data is preserved across every update.

CREATE TABLE IF NOT EXISTS app_secrets (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS trainer_profiles (
  trainer_id   TEXT PRIMARY KEY,
  studio_name  TEXT NOT NULL DEFAULT '',
  bio          TEXT NOT NULL DEFAULT '',
  default_unit TEXT NOT NULL DEFAULT 'kg',
  updated_at   INTEGER
);

CREATE TABLE IF NOT EXISTS trainer_templates (
  trainer_id     TEXT PRIMARY KEY,
  routines_json  TEXT NOT NULL DEFAULT '[]',
  custom_ex_json TEXT NOT NULL DEFAULT '[]',
  updated_at     INTEGER
);

CREATE TABLE IF NOT EXISTS students (
  id                TEXT PRIMARY KEY,
  trainer_id        TEXT NOT NULL,
  name              TEXT NOT NULL,
  goal              TEXT NOT NULL DEFAULT '',
  unit              TEXT NOT NULL DEFAULT 'kg',
  notes             TEXT NOT NULL DEFAULT '',
  status            TEXT NOT NULL DEFAULT 'active',
  invite_token_hash TEXT,
  pin_hash          TEXT NOT NULL,
  pin_set_at        TEXT,
  link_revoked      INTEGER NOT NULL DEFAULT 0,
  session_version   INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL,
  last_active_at    TEXT,
  deleted           INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_students_trainer ON students(trainer_id);
CREATE INDEX IF NOT EXISTS idx_students_invite  ON students(invite_token_hash);

CREATE TABLE IF NOT EXISTS student_schedules (
  student_id           TEXT PRIMARY KEY,
  daily_overrides_json TEXT NOT NULL DEFAULT '[]',
  weekly_rules_json    TEXT NOT NULL DEFAULT '[]',
  monthly_cycles_json  TEXT NOT NULL DEFAULT '[]',
  updated_at           INTEGER,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS student_states (
  student_id TEXT PRIMARY KEY,
  state_json TEXT NOT NULL DEFAULT '{}',
  rev        INTEGER NOT NULL DEFAULT 1,
  wid        TEXT,
  updated_at INTEGER,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS media_owners (
  hash         TEXT PRIMARY KEY,
  trainer_id   TEXT,
  student_id   TEXT,
  content_type TEXT,
  size         INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER
);

CREATE INDEX IF NOT EXISTS idx_media_trainer ON media_owners(trainer_id);
CREATE INDEX IF NOT EXISTS idx_media_student ON media_owners(student_id);
