/* api/coaching-db-sql.js
 * Persistent SQLite storage for ArachGym coaching platform using built-in node:sqlite.
 *
 * - Automatically applies api/schema.sql (CREATE TABLE IF NOT EXISTS).
 * - Automatically migrates existing data from coaching-db.json on first boot.
 * - Stores signing secret in app_secrets so updates never invalidate logins.
 * - Keeps all reads/writes durable across frontend deploys and Docker container rebuilds
 *   (as long as DATA_DIR is mounted to a persistent volume).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

function safeJsonParse(str, fallback) {
  try { return JSON.parse(str); } catch { return fallback; }
}

export function openCoachingSqlStore({ dataDir, legacyJsonFile, legacySecretFile }) {
  fs.mkdirSync(dataDir, { recursive: true });
  const sqliteFile = path.join(dataDir, 'arachgym-coaching.sqlite');
  const sql = new DatabaseSync(sqliteFile);

  sql.exec('PRAGMA journal_mode = WAL;');
  sql.exec('PRAGMA synchronous = NORMAL;');
  sql.exec('PRAGMA foreign_keys = ON;');

  const schema = fs.readFileSync(SCHEMA_FILE, 'utf8');
  sql.exec(schema);

  // Prepared statements
  const stmts = {
    getSecret: sql.prepare('SELECT value FROM app_secrets WHERE key = ?'),
    putSecret: sql.prepare('INSERT OR REPLACE INTO app_secrets (key, value, created_at) VALUES (?, ?, ?)'),

    upsertTrainer: sql.prepare(`
      INSERT OR REPLACE INTO trainer_profiles (trainer_id, studio_name, bio, default_unit, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `),
    upsertTemplate: sql.prepare(`
      INSERT OR REPLACE INTO trainer_templates (trainer_id, routines_json, custom_ex_json, updated_at)
      VALUES (?, ?, ?, ?)
    `),
    upsertStudent: sql.prepare(`
      INSERT OR REPLACE INTO students (
        id, trainer_id, name, goal, unit, notes, status,
        invite_token_hash, pin_hash, pin_set_at, link_revoked,
        session_version, created_at, last_active_at, deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `),
    upsertSchedule: sql.prepare(`
      INSERT OR REPLACE INTO student_schedules (
        student_id, daily_overrides_json, weekly_rules_json, monthly_cycles_json, updated_at
      ) VALUES (?, ?, ?, ?, ?)
    `),
    upsertState: sql.prepare(`
      INSERT OR REPLACE INTO student_states (student_id, state_json, rev, wid, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `),
    upsertMedia: sql.prepare(`
      INSERT OR REPLACE INTO media_owners (hash, trainer_id, student_id, content_type, size, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `),
  };

  function getOrCreateSecret() {
    const row = stmts.getSecret.get('coaching_signing_secret');
    if (row?.value) return row.value;

    let secret = '';
    if (legacySecretFile && fs.existsSync(legacySecretFile)) {
      try { secret = fs.readFileSync(legacySecretFile, 'utf8').trim(); } catch {}
    }
    if (!secret) secret = crypto.randomBytes(32).toString('hex');
    stmts.putSecret.run('coaching_signing_secret', secret, Date.now());
    return secret;
  }

  function saveAll(db) {
    sql.exec('BEGIN IMMEDIATE;');
    try {
      for (const [trainerId, p] of Object.entries(db.trainerProfiles || {})) {
        if (!p) continue;
        stmts.upsertTrainer.run(
          trainerId,
          String(p.studioName || ''),
          String(p.bio || ''),
          p.defaultUnit === 'lb' ? 'lb' : 'kg',
          p.updatedAt ?? null
        );
      }

      for (const [trainerId, t] of Object.entries(db.templates || {})) {
        if (!t) continue;
        stmts.upsertTemplate.run(
          trainerId,
          JSON.stringify(Array.isArray(t.routines) ? t.routines : []),
          JSON.stringify(Array.isArray(t.customEx) ? t.customEx : []),
          t.updatedAt ?? Date.now()
        );
      }

      for (const [id, s] of Object.entries(db.students || {})) {
        if (!s) continue;
        stmts.upsertStudent.run(
          id,
          s.trainerId,
          s.name || 'Student',
          s.goal || '',
          s.unit === 'lb' ? 'lb' : 'kg',
          s.notes || '',
          s.status || 'active',
          s.inviteTokenHash || null,
          s.pinHash || '',
          s.pinSetAt || null,
          s.linkRevoked ? 1 : 0,
          Number(s.sessionVersion) || 1,
          s.createdAt || new Date().toISOString(),
          s.lastActiveAt || null,
          s.deleted ? 1 : 0
        );
      }

      for (const [studentId, sch] of Object.entries(db.schedules || {})) {
        if (!sch || !db.students?.[studentId]) continue;
        stmts.upsertSchedule.run(
          studentId,
          JSON.stringify(Array.isArray(sch.dailyOverrides) ? sch.dailyOverrides : []),
          JSON.stringify(Array.isArray(sch.weeklyRules) ? sch.weeklyRules : []),
          JSON.stringify(Array.isArray(sch.monthlyCycles) ? sch.monthlyCycles : []),
          Date.now()
        );
      }

      for (const [studentId, st] of Object.entries(db.states || {})) {
        if (!st || !db.students?.[studentId]) continue;
        stmts.upsertState.run(
          studentId,
          JSON.stringify(st.state || {}),
          Number(st.rev) || 1,
          st.wid || null,
          st.updatedAt ?? Date.now()
        );
      }

      for (const [hash, m] of Object.entries(db.mediaOwners || {})) {
        if (!m) continue;
        stmts.upsertMedia.run(
          hash,
          m.trainerId || null,
          m.studentId || null,
          m.contentType || null,
          Number(m.size) || 0,
          m.createdAt ?? Date.now()
        );
      }

      sql.exec('COMMIT;');
    } catch (e) {
      sql.exec('ROLLBACK;');
      throw e;
    }
  }

  function loadAll() {
    const db = {
      trainerProfiles: {},
      templates: {},
      students: {},
      schedules: {},
      states: {},
      mediaOwners: {},
    };

    for (const r of sql.prepare('SELECT * FROM trainer_profiles').all()) {
      db.trainerProfiles[r.trainer_id] = {
        studioName: r.studio_name,
        bio: r.bio,
        defaultUnit: r.default_unit,
        updatedAt: r.updated_at,
      };
    }

    for (const r of sql.prepare('SELECT * FROM trainer_templates').all()) {
      db.templates[r.trainer_id] = {
        routines: safeJsonParse(r.routines_json, []),
        customEx: safeJsonParse(r.custom_ex_json, []),
        updatedAt: r.updated_at,
      };
    }

    for (const r of sql.prepare('SELECT * FROM students').all()) {
      db.students[r.id] = {
        id: r.id,
        trainerId: r.trainer_id,
        name: r.name,
        goal: r.goal,
        unit: r.unit,
        notes: r.notes,
        status: r.status,
        inviteTokenHash: r.invite_token_hash,
        pinHash: r.pin_hash,
        pinSetAt: r.pin_set_at,
        linkRevoked: !!r.link_revoked,
        sessionVersion: r.session_version,
        createdAt: r.created_at,
        lastActiveAt: r.last_active_at,
        deleted: !!r.deleted,
      };
    }

    for (const r of sql.prepare('SELECT * FROM student_schedules').all()) {
      db.schedules[r.student_id] = {
        dailyOverrides: safeJsonParse(r.daily_overrides_json, []),
        weeklyRules: safeJsonParse(r.weekly_rules_json, []),
        monthlyCycles: safeJsonParse(r.monthly_cycles_json, []),
      };
    }

    for (const r of sql.prepare('SELECT * FROM student_states').all()) {
      db.states[r.student_id] = {
        state: safeJsonParse(r.state_json, {}),
        rev: r.rev,
        wid: r.wid,
        updatedAt: r.updated_at,
      };
    }

    for (const r of sql.prepare('SELECT * FROM media_owners').all()) {
      db.mediaOwners[r.hash] = {
        trainerId: r.trainer_id,
        studentId: r.student_id,
        contentType: r.content_type,
        size: r.size,
        createdAt: r.created_at,
      };
    }

    // One-time automatic migration from legacy coaching-db.json if SQLite is empty
    const hasRows =
      Object.keys(db.students).length > 0 ||
      Object.keys(db.trainerProfiles).length > 0 ||
      Object.keys(db.templates).length > 0;

    if (!hasRows && legacyJsonFile && fs.existsSync(legacyJsonFile)) {
      try {
        const legacy = JSON.parse(fs.readFileSync(legacyJsonFile, 'utf8'));
        const merged = { ...db, ...legacy };
        saveAll(merged);
        console.log('[coaching-db-sql] Migrated existing coaching-db.json into SQLite tables.');
        return merged;
      } catch (e) {
        console.error('[coaching-db-sql] Failed legacy migration:', e.message);
      }
    }

    return db;
  }

  return {
    sqliteFile,
    getOrCreateSecret,
    loadAll,
    saveAll,
    close: () => sql.close(),
  };
}
