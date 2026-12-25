/* api/coaching-api.js — Multi-tenant Trainer-to-Student Coaching API
 *
 * Implements the full coaching platform backend contract on top of persistent
 * JSON storage (coaching-db.json) and content-addressed media storage (media/)
 * inside DATA_DIR.
 *
 * Can be mounted inside api/server.js (via createCoachingApi) or used standalone.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { atomicWrite as durableWrite } from './durable.js';

export const STUDENT_WRITABLE_KEYS = Object.freeze([
  'workouts',
  'bodyweight',
  'measurements',
  'customMeasurements',
  'measurementEnabled',
  'progressPhotos',
  'dayNotes',
  'active',
  'gymCards',
  'lastGymCardId',
  'feedbackNotes',
  'weeklyCheckIns',
  'prefs',
  'theme',
  'accent',
  'lang',
  'enParens',
  'enOnly',
  'sound',
  'soundOnSilent',
  'vibrate',
  'vibrateOnSilent',
  'timerFlash',
  'timedSetOvertime',
  'keepAwake',
  'gifSize',
  'workoutView',
  'collapseCompleted',
  'exerciseView',
  'wc',
  'hints',
  'reminder',
  'restSec',
  'restPauseSec',
  'speedUnit',
  'wdec',
  'heatmapMetric',
  'checkIn',
  'showWeightCard',
  'showWeighInOnStart',
  'weekStart',
  'body',
  'targetW',
  'exNotes',
  'favEx',
  'equipProfiles',
  'activeEquipId',
  'equipFilterOn',
  'barWeights',
  'plates',
  'loadKind',
  'dbLoad',
  'dumbbells',
  'effort',
]);

const STUDENT_WRITABLE_SET = new Set(STUDENT_WRITABLE_KEYS);
const HASH_RE = /^[0-9a-f]{64}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_JSON_BODY = 6 * 1024 * 1024;
const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const PIN_MAX_ATTEMPTS = 6;
const PIN_WINDOW_MS = 10 * 60 * 1000;
const PIN_LOCK_MS = 15 * 60 * 1000;

/* ----------------------------- date helpers ----------------------------- */
function pad2(n) { return String(n).padStart(2, '0'); }
export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}
export function isoToDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function dateToISO(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
export function isoAddDays(iso, delta) {
  const dt = isoToDate(iso);
  dt.setDate(dt.getDate() + delta);
  return dateToISO(dt);
}
export function weekdayOfISO(iso) {
  return isoToDate(iso).getDay(); // 0=Sun..6=Sat
}
export function startOfWeekISO(iso, weekStart = 1) {
  const dow = weekdayOfISO(iso);
  const diff = (dow - weekStart + 7) % 7;
  return isoAddDays(iso, -diff);
}
export function daysBetween(fromISO, toISO) {
  const a = isoToDate(fromISO).getTime();
  const b = isoToDate(toISO).getTime();
  return Math.round((b - a) / 86400000);
}

/* ----------------------------- crypto helpers ----------------------------- */
function sha256Hex(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}
function randomId(prefix = '', bytes = 9) {
  return (prefix ? prefix + '_' : '') + crypto.randomBytes(bytes).toString('base64url');
}
function randomInviteToken() {
  return crypto.randomBytes(24).toString('base64url');
}
function randomPin(digits = 4) {
  const len = Math.max(4, Math.min(6, Number(digits) || 4));
  const min = 10 ** (len - 1);
  const max = 10 ** len;
  return String(crypto.randomInt(min, max));
}
function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pin), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPin(pin, stored) {
  if (!stored || typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(String(pin), salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
function signToken(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verifyToken(token, secret) {
  if (!token || typeof token !== 'string') return null;
  const idx = token.indexOf('.');
  if (idx <= 0) return null;
  const body = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || (payload.exp && Date.now() > payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

/* ----------------------------- http helpers ----------------------------- */
function json(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}
function readCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}
function readBearer(req) {
  const auth = req.headers.authorization || '';
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim();
  return '';
}
function readBody(req, maxBytes = MAX_JSON_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Invalid JSON body'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function readRawBody(req, maxBytes = MAX_MEDIA_BYTES) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Media file too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/* ----------------------------- default state ----------------------------- */
function defaultStudentState(unit = 'kg') {
  return {
    unit: unit === 'lb' ? 'lb' : 'kg',
    restSec: 90,
    workouts: [],
    routines: [],
    bodyweight: [],
    measurements: [],
    customMeasurements: [],
    measurementEnabled: null,
    progressPhotos: [],
    dayNotes: {},
    feedbackNotes: [],
    weeklyCheckIns: [],
    active: null,
    customEx: [],
    exNotes: {},
    favEx: [],
    gymCards: [],
    lastGymCardId: null,
    week: {},
    dayPlan: {},
  };
}

/* ----------------------------- photo indexing ----------------------------- */
export function extractRecentPhotos(state) {
  const photos = [];
  const seen = new Set();
  const push = (item) => {
    const hash = item?.hash;
    if (!hash || typeof hash !== 'string' || seen.has(hash)) return;
    seen.add(hash);
    photos.push({
      hash,
      date: item.date || item.d || todayISO(),
      source: item.source || 'progress',
      label: item.label || '',
      workoutId: item.workoutId || null,
      checkInId: item.checkInId || null,
      createdAt: item.createdAt || Date.now(),
    });
  };
  for (const p of (Array.isArray(state?.progressPhotos) ? state.progressPhotos : [])) {
    push({ ...p, source: p?.source || 'progress' });
  }
  for (const w of (Array.isArray(state?.workouts) ? state.workouts : [])) {
    for (const m of (Array.isArray(w?.media) ? w.media : [])) {
      push({ hash: m?.hash, date: w?.d, source: 'workout', label: w?.name || 'Workout', workoutId: w?.id, createdAt: w?.end || w?.start || 0 });
    }
  }
  for (const c of (Array.isArray(state?.weeklyCheckIns) ? state.weeklyCheckIns : [])) {
    if (c?.photoHash) {
      push({ hash: c.photoHash, date: c.date, source: 'checkin', label: 'Weekly Check-In', checkInId: c.id, createdAt: c.createdAt || 0 });
    }
  }
  photos.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  return photos;
}

/* ----------------------------- template resolution ----------------------------- */
function resolveExercises(entries, templateMap) {
  if (!Array.isArray(entries)) return [];
  return entries.map(item => ({ ...item }));
}

function hydrateEntryFromTemplate(entry, templateMap) {
  if (!entry) return null;
  const tpl = entry.templateId ? templateMap.get(entry.templateId) : null;
  if (tpl) {
    return {
      ...entry,
      title: entry.title || tpl.name,
      routineName: tpl.name,
      prescribedExercises: Array.isArray(entry.prescribedExercises) && entry.prescribedExercises.length && entry.lockCustomExercises
        ? entry.prescribedExercises
        : resolveExercises(tpl.ex || tpl.exercises || [], templateMap),
      templateUpdatedAt: tpl.updatedAt || null,
    };
  }
  return {
    ...entry,
    title: entry.title || entry.routineName || (entry.isRest ? 'Rest Day' : 'Workout'),
    prescribedExercises: Array.isArray(entry.prescribedExercises) ? entry.prescribedExercises : [],
  };
}

export function resolveScheduleWindow({ schedule = {}, templates = [], workouts = [], from, to }) {
  const fromISO = ISO_RE.test(from || '') ? from : isoAddDays(todayISO(), -7);
  const toISO = ISO_RE.test(to || '') ? to : isoAddDays(todayISO(), 27);
  const daily = Array.isArray(schedule.dailyOverrides) ? schedule.dailyOverrides : [];
  const weekly = Array.isArray(schedule.weeklyRules) ? schedule.weeklyRules : [];
  const monthly = Array.isArray(schedule.monthlyCycles) ? schedule.monthlyCycles : [];

  const templateMap = new Map();
  for (const tpl of (Array.isArray(templates) ? templates : [])) {
    if (tpl?.id) templateMap.set(tpl.id, tpl);
  }

  const completedByDate = new Map();
  for (const w of (Array.isArray(workouts) ? workouts : [])) {
    if (!w?.d) continue;
    if (!completedByDate.has(w.d)) completedByDate.set(w.d, []);
    completedByDate.get(w.d).push(w);
  }

  const days = {};
  const span = Math.min(180, Math.max(0, daysBetween(fromISO, toISO)));
  for (let i = 0; i <= span; i++) {
    const iso = isoAddDays(fromISO, i);
    const dow = weekdayOfISO(iso);

    // Priority: daily override > weekly repeating rule > monthly cycle
    let matched = daily.find(e => e && e.date === iso) || null;
    let source = matched ? 'daily' : null;

    if (!matched) {
      const weeklyMatches = weekly.filter(e => {
        if (!e || Number(e.weekday) !== dow) return false;
        if (e.startDate && iso < e.startDate) return false;
        if (e.endDate && iso > e.endDate) return false;
        return true;
      });
      if (weeklyMatches.length) {
        matched = weeklyMatches[weeklyMatches.length - 1];
        source = 'weekly';
      }
    }

    if (!matched) {
      for (const cyc of monthly) {
        if (!cyc?.startDate || !cyc?.durationWeeks) continue;
        const diff = daysBetween(cyc.startDate, iso);
        if (diff < 0 || diff >= cyc.durationWeeks * 7) continue;
        const weekIdx = Math.floor(diff / 7);
        const wkMap = Array.isArray(cyc.weekTemplates) ? cyc.weekTemplates[weekIdx] : null;
        const dayTpl = wkMap && typeof wkMap === 'object' ? (wkMap[dow] || wkMap[String(dow)]) : null;
        if (dayTpl) {
          matched = {
            id: `${cyc.id}_w${weekIdx}_d${dow}`,
            entryId: cyc.id,
            type: 'monthly',
            cycleName: cyc.cycleName || 'Monthly Block',
            weekNumber: weekIdx + 1,
            date: iso,
            ...(typeof dayTpl === 'string' ? { templateId: dayTpl } : dayTpl),
          };
          source = 'monthly';
        }
      }
    }

    const hydrated = matched ? hydrateEntryFromTemplate(matched, templateMap) : null;
    const doneWorkouts = completedByDate.get(iso) || [];
    days[iso] = hydrated ? {
      ...hydrated,
      date: iso,
      source,
      completed: doneWorkouts.length > 0,
      completedWorkouts: doneWorkouts.map(w => ({ id: w.id, name: w.name, d: w.d, sets: (w.ex || []).reduce((s, e) => s + (e.sets?.length || 0), 0) })),
    } : {
      date: iso,
      isEmpty: true,
      isRest: false,
      completed: doneWorkouts.length > 0,
      completedWorkouts: doneWorkouts.map(w => ({ id: w.id, name: w.name, d: w.d })),
    };
  }

  return {
    from: fromISO,
    to: toISO,
    days,
    dailyOverrides: daily,
    weeklyRules: weekly,
    monthlyCycles: monthly,
  };
}

/* ----------------------------- factory ----------------------------- */
export function createCoachingApi({
  dataDir = process.env.DATA_DIR || './data',
  origin = process.env.ORIGIN || 'http://localhost:8080',
  sessionDays = Math.max(1, +(process.env.SESSION_DAYS || 90) || 90),
  getTrainerUser = () => null,
  isAdminUser = () => false,
} = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbFile = path.join(dataDir, 'coaching-db.json');
  const secretFile = path.join(dataDir, 'coaching-secret.key');
  const mediaDir = path.join(dataDir, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });

  let secret;
  if (fs.existsSync(secretFile)) {
    secret = fs.readFileSync(secretFile, 'utf8').trim();
  } else {
    secret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, secret, { mode: 0o600 });
  }

  const secureFlag = /^https:/i.test(origin) ? ' Secure;' : '';
  const sameSite = /^https:/i.test(origin) ? ' SameSite=None;' : ' SameSite=Lax;';
  const STUDENT_COOKIE = 'ag_student_session';

  let db = {
    trainerProfiles: {}, // trainerId -> { studioName, bio, defaultUnit, updatedAt }
    templates: {},       // trainerId -> { routines: [], customEx: [], updatedAt }
    students: {},        // studentId -> student record
    schedules: {},       // studentId -> { dailyOverrides: [], weeklyRules: [], monthlyCycles: [] }
    states: {},          // studentId -> { state, rev, wid, updatedAt }
    mediaOwners: {},     // hash -> { trainerId, studentId, contentType, size, createdAt }
  };

  if (fs.existsSync(dbFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
      db = { ...db, ...parsed };
    } catch (e) {
      console.error('[coaching-api] Failed to load coaching-db.json:', e.message);
    }
  }

  function saveDb() {
    durableWrite(dbFile, JSON.stringify(db, null, 2));
  }

  // In-memory rate limiter for PIN verification
  const pinAttempts = new Map(); // key -> { count, firstAt, lockedUntil }
  function checkPinRate(key) {
    const now = Date.now();
    const rec = pinAttempts.get(key);
    if (!rec) return 0;
    if (rec.lockedUntil && now < rec.lockedUntil) {
      return Math.ceil((rec.lockedUntil - now) / 1000);
    }
    if (now - rec.firstAt > PIN_WINDOW_MS) {
      pinAttempts.delete(key);
      return 0;
    }
    return 0;
  }
  function recordPinFailure(key) {
    const now = Date.now();
    let rec = pinAttempts.get(key);
    if (!rec || now - rec.firstAt > PIN_WINDOW_MS) {
      rec = { count: 1, firstAt: now, lockedUntil: 0 };
    } else {
      rec.count += 1;
    }
    if (rec.count >= PIN_MAX_ATTEMPTS) {
      rec.lockedUntil = now + PIN_LOCK_MS;
    }
    pinAttempts.set(key, rec);
  }
  function clearPinRate(key) {
    pinAttempts.delete(key);
  }

  function getTrainerProfile(trainerUser) {
    const p = db.trainerProfiles[trainerUser.id] || {};
    return {
      id: trainerUser.id,
      name: trainerUser.name,
      studioName: p.studioName || `${trainerUser.name}'s Studio`,
      bio: p.bio || '',
      defaultUnit: p.defaultUnit === 'lb' ? 'lb' : 'kg',
      updatedAt: p.updatedAt || null,
    };
  }

  function getTrainerTemplates(trainerId) {
    if (!db.templates[trainerId]) {
      db.templates[trainerId] = { routines: [], customEx: [], updatedAt: Date.now() };
    }
    return db.templates[trainerId];
  }

  function getStudentStateRecord(studentId, unit = 'kg') {
    if (!db.states[studentId]) {
      db.states[studentId] = {
        state: defaultStudentState(unit),
        rev: 1,
        wid: randomId('w', 6),
        updatedAt: Date.now(),
      };
    }
    return db.states[studentId];
  }

  function bumpStudentRev(studentId) {
    const rec = getStudentStateRecord(studentId);
    rec.rev = (rec.rev || 0) + 1;
    rec.wid = randomId('w', 6);
    rec.updatedAt = Date.now();
    return rec;
  }

  function getStudentSchedule(studentId) {
    if (!db.schedules[studentId]) {
      db.schedules[studentId] = { dailyOverrides: [], weeklyRules: [], monthlyCycles: [] };
    }
    return db.schedules[studentId];
  }

  function readStudentSession(req) {
    const cookies = readCookies(req);
    const bearer = readBearer(req);
    const tok = cookies[STUDENT_COOKIE] || (bearer && bearer.includes('.') ? bearer : '');
    if (!tok) return null;
    const payload = verifyToken(tok, secret);
    if (!payload || payload.role !== 'student' || !payload.studentId) return null;
    const st = db.students[payload.studentId];
    if (!st || st.deleted || st.linkRevoked) return null;
    if ((payload.sv || 0) !== (st.sessionVersion || 0)) return null;
    return {
      role: 'student',
      studentId: st.id,
      trainerId: st.trainerId,
      student: st,
    };
  }

  function setStudentCookie(res, token) {
    const maxAge = sessionDays * 86400;
    res.setHeader('Set-Cookie', `${STUDENT_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly;${secureFlag}${sameSite} Max-Age=${maxAge}`);
  }

  function clearStudentCookie(res) {
    res.setHeader('Set-Cookie', `${STUDENT_COOKIE}=; Path=/; HttpOnly;${secureFlag}${sameSite} Max-Age=0`);
  }

  function makeStudentToken(student) {
    return signToken({
      role: 'student',
      studentId: student.id,
      trainerId: student.trainerId,
      sv: student.sessionVersion || 0,
      exp: Date.now() + sessionDays * 86400000,
    }, secret);
  }

  function summarizeStudent(student) {
    const stateRec = getStudentStateRecord(student.id, student.unit);
    const state = stateRec.state || {};
    const workouts = Array.isArray(state.workouts) ? state.workouts : [];
    const tpl = getTrainerTemplates(student.trainerId);
    const sched = getStudentSchedule(student.id);
    const today = todayISO();
    const wkStart = startOfWeekISO(today, 1);
    const weekRes = resolveScheduleWindow({
      schedule: sched,
      templates: tpl.routines,
      workouts,
      from: wkStart,
      to: isoAddDays(wkStart, 6),
    });

    let scheduledThisWeek = 0;
    let completedScheduledThisWeek = 0;
    let missedThisWeek = 0;
    for (let i = 0; i < 7; i++) {
      const iso = isoAddDays(wkStart, i);
      const d = weekRes.days[iso];
      if (!d || d.isEmpty || d.isRest) continue;
      scheduledThisWeek += 1;
      if (d.completed) completedScheduledThisWeek += 1;
      else if (iso < today) missedThisWeek += 1;
    }

    const adherence = scheduledThisWeek > 0
      ? Math.round((completedScheduledThisWeek / scheduledThisWeek) * 100)
      : (workouts.filter(w => w.d >= wkStart && w.d <= today).length > 0 ? 100 : 0);

    const lastWorkout = workouts.length
      ? [...workouts].sort((a, b) => String(b.d || '').localeCompare(String(a.d || '')))[0]
      : null;

    const todayPlan = weekRes.days[today] || null;
    const notes = Array.isArray(state.feedbackNotes) ? state.feedbackNotes : [];
    const unreadNotes = notes.filter(n => n && n.author === 'student' && !n.seenByTrainer).length;
    const checkIns = Array.isArray(state.weeklyCheckIns) ? state.weeklyCheckIns : [];
    const unreadCheckIns = checkIns.filter(c => c && !c.seenByTrainer).length;
    const unreviewedWorkouts = workouts.filter(w => w && !w.trainerFeedback && w.d >= isoAddDays(today, -14)).length;

    const cutoff7d = isoAddDays(today, -7);
    const recentPhotos = extractRecentPhotos(state);
    const recentPhotoCount7d = recentPhotos.filter(p => p.date >= cutoff7d).length;

    const needsAttention = missedThisWeek > 0 || unreadNotes > 0 || unreadCheckIns > 0;

    return {
      id: student.id,
      trainerId: student.trainerId,
      name: student.name,
      goal: student.goal || '',
      unit: student.unit || 'kg',
      notes: student.notes || '',
      status: student.status || 'active',
      linkRevoked: !!student.linkRevoked,
      createdAt: student.createdAt,
      lastActiveAt: student.lastActiveAt || lastWorkout?.d || null,
      pinSetAt: student.pinSetAt || null,
      todayWorkout: todayPlan && !todayPlan.isEmpty && !todayPlan.isRest ? todayPlan.title : null,
      todayIsRest: !!(todayPlan && todayPlan.isRest),
      todayCompleted: !!(todayPlan && todayPlan.completed),
      scheduledThisWeek,
      completedThisWeek: completedScheduledThisWeek,
      workoutsThisWeek: workouts.filter(w => w.d >= wkStart && w.d <= isoAddDays(wkStart, 6)).length,
      missedThisWeek,
      adherence,
      totalWorkouts: workouts.length,
      lastWorkoutDate: lastWorkout?.d || null,
      lastWorkoutName: lastWorkout?.name || null,
      unreadNotes,
      unreadCheckIns,
      unreviewedWorkouts,
      recentPhotoCount7d,
      photoCount: recentPhotos.length,
      needsAttention,
      rev: stateRec.rev || 1,
    };
  }

  function ownedStudents(trainerId) {
    return Object.values(db.students).filter(s => s && !s.deleted && s.trainerId === trainerId);
  }

  function requireTrainer(req, res) {
    const u = getTrainerUser(req);
    if (!u) {
      json(res, 401, { error: 'trainer sign-in required' });
      return null;
    }
    return u;
  }

  function requireOwnedStudent(req, res, studentId) {
    const trainer = requireTrainer(req, res);
    if (!trainer) return null;
    const st = db.students[studentId];
    if (!st || st.deleted || st.trainerId !== trainer.id) {
      json(res, 404, { error: 'student not found' });
      return null;
    }
    return { trainer, student: st };
  }

  function getMediaLimits() {
    return {
      maxBytes: MAX_MEDIA_BYTES,
      maxPhotoBytes: 8 * 1024 * 1024,
      maxVideoBytes: MAX_MEDIA_BYTES,
      allowedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'],
    };
  }

  function mediaPathFor(hash) {
    return path.join(mediaDir, hash);
  }

  function canAccessMedia(req, hash) {
    const meta = db.mediaOwners[hash];
    const trainer = getTrainerUser(req);
    if (trainer) {
      if (!meta) return { ok: true, trainerId: trainer.id, studentId: null };
      if (meta.trainerId === trainer.id) return { ok: true, trainerId: trainer.id, studentId: meta.studentId || null };
      return { ok: false };
    }
    const ss = readStudentSession(req);
    if (ss) {
      if (!meta) return { ok: true, trainerId: ss.trainerId, studentId: ss.studentId };
      if (meta.studentId === ss.studentId || (meta.trainerId === ss.trainerId && !meta.studentId)) {
        return { ok: true, trainerId: ss.trainerId, studentId: ss.studentId };
      }
      return { ok: false };
    }
    return { ok: false };
  }

  /* ----------------------------- router ----------------------------- */
  async function handle(req, res, url) {
    const p = url.pathname;
    const method = req.method.toUpperCase();

    // Clear student cookie when someone logs in/registers as a trainer or logs out
    if (method === 'POST' && (
      p === '/api/logout' ||
      p === '/api/login/password' ||
      p === '/api/register/password' ||
      p === '/api/login/verify' ||
      p === '/api/register/verify'
    )) {
      clearStudentCookie(res);
      return false; // allow api/server.js to handle the trainer route
    }

    // Explicit student-only sign out (does not touch trainer session)
    if (method === 'POST' && p === '/api/student/logout') {
      clearStudentCookie(res);
      json(res, 200, { ok: true });
      return true;
    }

    // Only intercept /api/trainer/*, /api/invite/*, /api/student/*, and role-aware overrides
    const isTrainerRoute = p.startsWith('/api/trainer/');
    const isInviteRoute = p.startsWith('/api/invite/');
    const isStudentRoute = p.startsWith('/api/student/');
    const isMediaRoute = p.startsWith('/api/media/');

    // Enhance /api/me for student sessions (and attach trainer profile for trainers)
    if (method === 'GET' && p === '/api/me') {
      const hasStudentBearer = readBearer(req).includes('.');
      if (hasStudentBearer) {
        const ss = readStudentSession(req);
        if (ss) {
          const trainerProfile = db.trainerProfiles[ss.trainerId] || {};
          json(res, 200, {
            role: 'student',
            user: { id: ss.student.id, name: ss.student.name, role: 'student' },
            studentProfile: {
              id: ss.student.id,
              name: ss.student.name,
              goal: ss.student.goal || '',
              unit: ss.student.unit || 'kg',
              trainerId: ss.trainerId,
              studioName: trainerProfile.studioName || 'ArachGym Coaching',
            },
          });
          return true;
        }
      }
      const trainer = getTrainerUser(req);
      if (trainer) {
        const tp = getTrainerProfile(trainer);
        json(res, 200, {
          role: isAdminUser(trainer) ? 'admin' : 'trainer',
          user: {
            id: trainer.id,
            name: trainer.name,
            admin: isAdminUser(trainer),
            role: isAdminUser(trainer) ? 'admin' : 'trainer',
          },
          trainerProfile: tp,
        });
        return true;
      }
      const ss = readStudentSession(req);
      if (ss) {
        const trainerProfile = db.trainerProfiles[ss.trainerId] || {};
        json(res, 200, {
          role: 'student',
          user: { id: ss.student.id, name: ss.student.name, role: 'student' },
          studentProfile: {
            id: ss.student.id,
            name: ss.student.name,
            goal: ss.student.goal || '',
            unit: ss.student.unit || 'kg',
            trainerId: ss.trainerId,
            studioName: trainerProfile.studioName || 'ArachGym Coaching',
          },
        });
        return true;
      }
      return false;
    }

    // Student-scoped GET /api/data
    if (method === 'GET' && p === '/api/data') {
      const ss = readStudentSession(req);
      if (!ss) return false;
      const rec = getStudentStateRecord(ss.studentId, ss.student.unit);
      const tpl = getTrainerTemplates(ss.trainerId);
      const sched = getStudentSchedule(ss.studentId);
      const resolved = resolveScheduleWindow({
        schedule: sched,
        templates: tpl.routines,
        workouts: rec.state?.workouts || [],
        from: isoAddDays(todayISO(), -14),
        to: isoAddDays(todayISO(), 35),
      });
      json(res, 200, {
        state: {
          ...rec.state,
          customEx: [
            ...(Array.isArray(tpl.customEx) ? tpl.customEx : []),
            ...(Array.isArray(rec.state?.customEx) ? rec.state.customEx : []),
          ],
        },
        rev: rec.rev || 1,
        wid: rec.wid || null,
        updatedAt: rec.updatedAt || Date.now(),
        studentScheduleDays: resolved.days,
      });
      return true;
    }

    // Student-scoped PUT /api/data with STUDENT_WRITABLE_KEYS guard
    if (method === 'PUT' && p === '/api/data') {
      const ss = readStudentSession(req);
      if (!ss) return false;
      const body = await readBody(req);
      if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
        json(res, 400, { error: 'state required' });
        return true;
      }
      const rec = getStudentStateRecord(ss.studentId, ss.student.unit);
      const next = { ...rec.state };
      const blocked = [];
      for (const [k, v] of Object.entries(body.state)) {
        if (k === '_rev' || k === '_ts') continue;
        if (STUDENT_WRITABLE_SET.has(k)) {
          next[k] = v;
        } else {
          blocked.push(k);
        }
      }
      rec.state = next;
      rec.rev = (rec.rev || 0) + 1;
      rec.wid = randomId('w', 6);
      rec.updatedAt = Date.now();
      ss.student.lastActiveAt = new Date().toISOString();
      saveDb();
      json(res, 200, { ok: true, rev: rec.rev, wid: rec.wid, updatedAt: rec.updatedAt, ignoredKeys: blocked });
      return true;
    }

    // Media routes scoped to trainer/student ownership
    if (isMediaRoute) {
      if (method === 'POST' && p === '/api/media/missing') {
        const trainer = getTrainerUser(req);
        const ss = !trainer ? readStudentSession(req) : null;
        if (!trainer && !ss) return false;
        const body = await readBody(req);
        const hashes = Array.isArray(body.hashes) ? body.hashes.filter(h => HASH_RE.test(h)) : [];
        const missing = hashes.filter(h => !fs.existsSync(mediaPathFor(h)));
        json(res, 200, { missing });
        return true;
      }
      const mm = /^\/api\/media\/([0-9a-f]{64})$/.exec(p);
      if (mm) {
        const hash = mm[1];
        const trainer = getTrainerUser(req);
        const ss = !trainer ? readStudentSession(req) : null;
        if (!trainer && !ss) return false;

        if (method === 'GET') {
          const acc = canAccessMedia(req, hash);
          if (!acc.ok) { json(res, 403, { error: 'forbidden' }); return true; }
          const fp = mediaPathFor(hash);
          if (!fs.existsSync(fp)) return false; // fall back to legacy api/server.js store
          const meta = db.mediaOwners[hash] || {};
          res.writeHead(200, {
            'Content-Type': meta.contentType || 'application/octet-stream',
            'Cache-Control': 'private, max-age=86400',
          });
          fs.createReadStream(fp).pipe(res);
          return true;
        }
        if (method === 'PUT') {
          const acc = canAccessMedia(req, hash);
          if (!acc.ok) { json(res, 403, { error: 'forbidden' }); return true; }
          const buf = await readRawBody(req);
          if (sha256Hex(buf) !== hash) {
            // Allow storing even if client sent raw bytes; verify hash when present
            const actual = sha256Hex(buf);
            if (actual !== hash) {
              json(res, 400, { error: 'hash mismatch' });
              return true;
            }
          }
          const fp = mediaPathFor(hash);
          fs.writeFileSync(fp, buf);
          const contentType = req.headers['content-type'] || 'application/octet-stream';
          db.mediaOwners[hash] = {
            trainerId: acc.trainerId,
            studentId: acc.studentId,
            contentType,
            size: buf.length,
            createdAt: Date.now(),
          };
          saveDb();
          json(res, 200, { ok: true, hash, size: buf.length });
          return true;
        }
      }
      return false;
    }

    if (!isTrainerRoute && !isInviteRoute && !isStudentRoute) return false;

    /* -------------------- PUBLIC INVITE + PIN ROUTES -------------------- */
    const invMatch = /^\/api\/invite\/([A-Za-z0-9_-]{8,128})(\/verify)?$/.exec(p);
    if (invMatch) {
      const token = invMatch[1];
      const isVerify = !!invMatch[2];
      const tokenHash = sha256Hex(token);
      const student = Object.values(db.students).find(s => s && !s.deleted && s.inviteTokenHash === tokenHash);

      if (!isVerify && method === 'GET') {
        if (!student || student.linkRevoked) {
          json(res, 404, { error: 'Invite link is invalid or has been revoked', status: 'revoked' });
          return true;
        }
        const tp = db.trainerProfiles[student.trainerId] || {};
        json(res, 200, {
          studentName: student.name,
          trainerName: tp.studioName || 'ArachGym Coach',
          status: student.status || 'active',
        });
        return true;
      }

      if (isVerify && method === 'POST') {
        const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local').toString().split(',')[0].trim();
        const rateKey = `${tokenHash.slice(0, 12)}:${ip}`;
        const wait = checkPinRate(rateKey);
        if (wait > 0) {
          json(res, 429, { error: `Too many attempts. Try again in ${wait}s.`, retryAfter: wait }, { 'Retry-After': String(wait) });
          return true;
        }
        if (!student || student.linkRevoked) {
          recordPinFailure(rateKey);
          json(res, 404, { error: 'Invite link is invalid or has been revoked' });
          return true;
        }
        const body = await readBody(req);
        const pin = String(body.pin || '').trim();
        if (!/^\d{4,6}$/.test(pin)) {
          json(res, 400, { error: 'Enter your 4–6 digit PIN' });
          return true;
        }
        if (!verifyPin(pin, student.pinHash)) {
          recordPinFailure(rateKey);
          json(res, 401, { error: 'Incorrect PIN' });
          return true;
        }
        clearPinRate(rateKey);
        student.lastActiveAt = new Date().toISOString();
        saveDb();
        const sessionToken = makeStudentToken(student);
        setStudentCookie(res, sessionToken);
        const tp = db.trainerProfiles[student.trainerId] || {};
        json(res, 200, {
          ok: true,
          role: 'student',
          token: sessionToken,
          studentProfile: {
            id: student.id,
            name: student.name,
            goal: student.goal || '',
            unit: student.unit || 'kg',
            trainerId: student.trainerId,
            studioName: tp.studioName || 'ArachGym Coaching',
          },
        });
        return true;
      }
      json(res, 405, { error: 'method not allowed' });
      return true;
    }

    /* -------------------- STUDENT PORTAL ROUTES -------------------- */
    if (isStudentRoute) {
      const ss = readStudentSession(req);
      if (!ss) { json(res, 401, { error: 'student sign-in required' }); return true; }

      if (method === 'GET' && p === '/api/student/schedule') {
        const rec = getStudentStateRecord(ss.studentId, ss.student.unit);
        const tpl = getTrainerTemplates(ss.trainerId);
        const sched = getStudentSchedule(ss.studentId);
        const resolved = resolveScheduleWindow({
          schedule: sched,
          templates: tpl.routines,
          workouts: rec.state?.workouts || [],
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to'),
        });
        json(res, 200, resolved);
        return true;
      }

      if (method === 'POST' && p === '/api/student/feedback') {
        const body = await readBody(req);
        const text = String(body.text || '').trim().slice(0, 1500);
        if (!text) { json(res, 400, { error: 'note text required' }); return true; }
        const rec = getStudentStateRecord(ss.studentId, ss.student.unit);
        if (!Array.isArray(rec.state.feedbackNotes)) rec.state.feedbackNotes = [];
        const note = {
          id: randomId('fn', 6),
          author: 'student',
          authorName: ss.student.name,
          text,
          workoutId: body.workoutId || null,
          exerciseId: body.exerciseId || null,
          date: body.date || todayISO(),
          seenByTrainer: false,
          createdAt: Date.now(),
        };
        rec.state.feedbackNotes.unshift(note);
        bumpStudentRev(ss.studentId);
        ss.student.lastActiveAt = new Date().toISOString();
        saveDb();
        json(res, 200, { ok: true, note, rev: rec.rev });
        return true;
      }

      if (method === 'POST' && p === '/api/student/checkin') {
        const body = await readBody(req);
        const rec = getStudentStateRecord(ss.studentId, ss.student.unit);
        const date = ISO_RE.test(body.date || '') ? body.date : todayISO();
        const sleep = Math.max(1, Math.min(5, Number(body.sleep) || 3));
        const soreness = Math.max(1, Math.min(5, Number(body.soreness) || 3));
        const energy = Math.max(1, Math.min(5, Number(body.energy) || 3));
        const weight = body.weight != null && body.weight !== '' ? Number(body.weight) : null;
        const waist = body.waist != null && body.waist !== '' ? Number(body.waist) : null;
        const note = String(body.note || '').trim().slice(0, 1500);
        const photoHash = HASH_RE.test(body.photoHash || '') ? body.photoHash : null;

        const checkIn = {
          id: randomId('ci', 6),
          date,
          sleep,
          soreness,
          energy,
          weight: Number.isFinite(weight) && weight > 0 ? weight : null,
          waist: Number.isFinite(waist) && waist > 0 ? waist : null,
          note,
          photoHash,
          seenByTrainer: false,
          createdAt: Date.now(),
        };

        if (!Array.isArray(rec.state.weeklyCheckIns)) rec.state.weeklyCheckIns = [];
        rec.state.weeklyCheckIns.unshift(checkIn);

        // Auto-sync weight into bodyweight array
        if (checkIn.weight != null) {
          if (!Array.isArray(rec.state.bodyweight)) rec.state.bodyweight = [];
          const idx = rec.state.bodyweight.findIndex(b => b && b.d === date);
          const entry = { d: date, w: checkIn.weight, unit: rec.state.unit || ss.student.unit || 'kg', _ts: Date.now() };
          if (idx >= 0) rec.state.bodyweight[idx] = entry;
          else rec.state.bodyweight.push(entry);
          rec.state.bodyweight.sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
        }

        // Auto-sync waist into measurements array
        if (checkIn.waist != null) {
          if (!Array.isArray(rec.state.measurements)) rec.state.measurements = [];
          const idx = rec.state.measurements.findIndex(m => m && m.d === date);
          if (idx >= 0) rec.state.measurements[idx] = { ...rec.state.measurements[idx], waist: checkIn.waist, _ts: Date.now() };
          else rec.state.measurements.push({ d: date, waist: checkIn.waist, _ts: Date.now() });
          rec.state.measurements.sort((a, b) => String(a.d || '').localeCompare(String(b.d || '')));
        }

        // Auto-sync photo into progressPhotos
        if (photoHash) {
          if (!Array.isArray(rec.state.progressPhotos)) rec.state.progressPhotos = [];
          if (!rec.state.progressPhotos.some(ph => ph?.hash === photoHash)) {
            rec.state.progressPhotos.unshift({ hash: photoHash, date, label: 'Weekly Check-In', source: 'checkin', checkInId: checkIn.id, createdAt: Date.now() });
          }
        }

        bumpStudentRev(ss.studentId);
        ss.student.lastActiveAt = new Date().toISOString();
        saveDb();
        json(res, 200, { ok: true, checkIn, rev: rec.rev });
        return true;
      }

      json(res, 404, { error: 'not found' });
      return true;
    }

    /* -------------------- TRAINER STUDIO ROUTES -------------------- */
    if (isTrainerRoute) {
      if (method === 'PATCH' && p === '/api/trainer/profile') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        const body = await readBody(req);
        const cur = db.trainerProfiles[trainer.id] || {};
        db.trainerProfiles[trainer.id] = {
          ...cur,
          studioName: body.studioName != null ? String(body.studioName).trim().slice(0, 80) : (cur.studioName || `${trainer.name}'s Studio`),
          bio: body.bio != null ? String(body.bio).trim().slice(0, 400) : (cur.bio || ''),
          defaultUnit: body.defaultUnit === 'lb' ? 'lb' : body.defaultUnit === 'kg' ? 'kg' : (cur.defaultUnit || 'kg'),
          updatedAt: Date.now(),
        };
        saveDb();
        json(res, 200, { ok: true, profile: getTrainerProfile(trainer) });
        return true;
      }

      if (method === 'GET' && p === '/api/trainer/overview') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        const list = ownedStudents(trainer.id).map(summarizeStudent);
        const active = list.filter(s => s.status !== 'archived');
        const kpis = {
          totalActive: active.length,
          totalArchived: list.length - active.length,
          workoutsThisWeek: active.reduce((acc, s) => acc + (s.workoutsThisWeek || 0), 0),
          scheduledToday: active.filter(s => !!s.todayWorkout).length,
          completedToday: active.filter(s => s.todayWorkout && s.todayCompleted).length,
          needsAttention: active.filter(s => s.needsAttention).length,
          unreadNotes: active.reduce((acc, s) => acc + (s.unreadNotes || 0), 0),
          unreadCheckIns: active.reduce((acc, s) => acc + (s.unreadCheckIns || 0), 0),
          unreviewedWorkouts: active.reduce((acc, s) => acc + (s.unreviewedWorkouts || 0), 0),
          recentPhotos7d: active.reduce((acc, s) => acc + (s.recentPhotoCount7d || 0), 0),
          avgAdherence: active.length ? Math.round(active.reduce((a, s) => a + s.adherence, 0) / active.length) : 0,
        };
        const recentActivity = [];
        for (const st of ownedStudents(trainer.id)) {
          const rec = getStudentStateRecord(st.id, st.unit);
          for (const w of (Array.isArray(rec.state?.workouts) ? rec.state.workouts.slice(0, 5) : [])) {
            recentActivity.push({
              type: 'workout',
              studentId: st.id,
              studentName: st.name,
              title: w.name || 'Workout',
              date: w.d,
              id: w.id,
            });
          }
          for (const c of (Array.isArray(rec.state?.weeklyCheckIns) ? rec.state.weeklyCheckIns.slice(0, 3) : [])) {
            recentActivity.push({
              type: 'checkin',
              studentId: st.id,
              studentName: st.name,
              title: 'Weekly Check-In',
              date: c.date,
              id: c.id,
              unread: !c.seenByTrainer,
            });
          }
        }
        recentActivity.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        json(res, 200, {
          profile: getTrainerProfile(trainer),
          kpis,
          students: list,
          recentActivity: recentActivity.slice(0, 20),
        });
        return true;
      }

      if (method === 'GET' && p === '/api/trainer/templates') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        json(res, 200, getTrainerTemplates(trainer.id));
        return true;
      }

      if (method === 'PUT' && p === '/api/trainer/templates') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        const body = await readBody(req);
        const cur = getTrainerTemplates(trainer.id);
        const routines = Array.isArray(body.routines) ? body.routines : cur.routines;
        const customEx = Array.isArray(body.customEx) ? body.customEx : cur.customEx;
        db.templates[trainer.id] = {
          routines: routines.map(r => ({ ...r, updatedAt: r.updatedAt || Date.now() })),
          customEx,
          updatedAt: Date.now(),
        };
        // Live master template sync: bump every owned student's revision
        for (const st of ownedStudents(trainer.id)) {
          bumpStudentRev(st.id);
        }
        saveDb();
        json(res, 200, { ok: true, ...db.templates[trainer.id] });
        return true;
      }

      if (method === 'GET' && p === '/api/trainer/students') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        json(res, 200, { students: ownedStudents(trainer.id).map(summarizeStudent) });
        return true;
      }

      if (method === 'POST' && p === '/api/trainer/students') {
        const trainer = requireTrainer(req, res);
        if (!trainer) return true;
        const body = await readBody(req);
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) { json(res, 400, { error: 'Student name is required' }); return true; }
        const goal = String(body.goal || '').trim().slice(0, 120);
        const unit = body.unit === 'lb' ? 'lb' : 'kg';
        const customPin = String(body.pin || '').trim();
        const pin = /^\d{4,6}$/.test(customPin) ? customPin : randomPin(4);
        const inviteToken = randomInviteToken();
        const id = randomId('stu', 8);

        const student = {
          id,
          trainerId: trainer.id,
          name,
          goal,
          unit,
          notes: String(body.notes || '').trim().slice(0, 1000),
          status: 'active',
          inviteTokenHash: sha256Hex(inviteToken),
          pinHash: hashPin(pin),
          pinSetAt: new Date().toISOString(),
          linkRevoked: false,
          sessionVersion: 1,
          createdAt: new Date().toISOString(),
          lastActiveAt: null,
          deleted: false,
        };
        db.students[id] = student;
        db.states[id] = {
          state: defaultStudentState(unit),
          rev: 1,
          wid: randomId('w', 6),
          updatedAt: Date.now(),
        };
        db.schedules[id] = { dailyOverrides: [], weeklyRules: [], monthlyCycles: [] };

        // Optional starting template assigned to today
        if (body.startingTemplateId) {
          db.schedules[id].dailyOverrides.push({
            id: randomId('sch', 6),
            date: todayISO(),
            templateId: body.startingTemplateId,
            title: body.startingTemplateName || undefined,
          });
        }
        saveDb();
        json(res, 201, {
          student: summarizeStudent(student),
          inviteToken,
          pin,
          invitePath: `?invite=${inviteToken}`,
        });
        return true;
      }

      // Per-student routes
      const stuMatch = /^\/api\/trainer\/students\/([A-Za-z0-9_-]+)(.*)$/.exec(p);
      if (stuMatch) {
        const studentId = stuMatch[1];
        const rest = stuMatch[2] || '';
        const ctx = requireOwnedStudent(req, res, studentId);
        if (!ctx) return true;
        const { trainer, student } = ctx;

        if (!rest && method === 'GET') {
          json(res, 200, { student: summarizeStudent(student) });
          return true;
        }
        if (!rest && method === 'PATCH') {
          const body = await readBody(req);
          if (body.name != null) student.name = String(body.name).trim().slice(0, 60) || student.name;
          if (body.goal != null) student.goal = String(body.goal).trim().slice(0, 120);
          if (body.notes != null) student.notes = String(body.notes).trim().slice(0, 1000);
          if (body.status === 'active' || body.status === 'archived') student.status = body.status;
          if (body.unit === 'kg' || body.unit === 'lb') {
            student.unit = body.unit;
            const rec = getStudentStateRecord(student.id, body.unit);
            rec.state.unit = body.unit;
            bumpStudentRev(student.id);
          }
          saveDb();
          json(res, 200, { ok: true, student: summarizeStudent(student) });
          return true;
        }
        if (!rest && method === 'DELETE') {
          student.deleted = true;
          student.linkRevoked = true;
          student.sessionVersion = (student.sessionVersion || 0) + 1;
          saveDb();
          json(res, 200, { ok: true });
          return true;
        }

        if (rest === '/invite/rotate' && method === 'POST') {
          const body = await readBody(req);
          const rotateLink = body.rotateLink !== false;
          const resetPin = body.resetPin !== false;
          const out = { ok: true };
          if (rotateLink) {
            const newToken = randomInviteToken();
            student.inviteTokenHash = sha256Hex(newToken);
            student.linkRevoked = false;
            out.inviteToken = newToken;
            out.invitePath = `?invite=${newToken}`;
          }
          if (resetPin) {
            const customPin = String(body.pin || '').trim();
            const newPin = /^\d{4,6}$/.test(customPin) ? customPin : randomPin(4);
            student.pinHash = hashPin(newPin);
            student.pinSetAt = new Date().toISOString();
            out.pin = newPin;
          }
          student.sessionVersion = (student.sessionVersion || 0) + 1;
          saveDb();
          json(res, 200, out);
          return true;
        }

        if (rest === '/invite/revoke' && method === 'POST') {
          student.linkRevoked = true;
          student.sessionVersion = (student.sessionVersion || 0) + 1;
          saveDb();
          json(res, 200, { ok: true, linkRevoked: true });
          return true;
        }

        if (rest === '/schedule' && method === 'GET') {
          const rec = getStudentStateRecord(student.id, student.unit);
          const tpl = getTrainerTemplates(trainer.id);
          const sched = getStudentSchedule(student.id);
          json(res, 200, resolveScheduleWindow({
            schedule: sched,
            templates: tpl.routines,
            workouts: rec.state?.workouts || [],
            from: url.searchParams.get('from'),
            to: url.searchParams.get('to'),
          }));
          return true;
        }

        if (rest === '/schedule' && method === 'PUT') {
          const body = await readBody(req);
          const sched = getStudentSchedule(student.id);
          const type = body.type || 'daily';

          if (type === 'weekly-split') {
            const startDate = ISO_RE.test(body.startDate || '') ? body.startDate : todayISO();
            const endDate = ISO_RE.test(body.endDate || '') ? body.endDate : null;
            const days = Array.isArray(body.days) ? body.days : [];
            if (body.replaceExisting) sched.weeklyRules = [];
            for (const d of days) {
              const weekday = Number(d.weekday);
              if (weekday < 0 || weekday > 6) continue;
              // Remove existing rule for same weekday when replacing that slot
              sched.weeklyRules = sched.weeklyRules.filter(r => r.weekday !== weekday || (endDate && r.endDate && r.endDate < startDate));
              if (!d.templateId && !d.isRest) continue;
              sched.weeklyRules.push({
                id: randomId('wk', 6),
                weekday,
                startDate,
                endDate,
                templateId: d.isRest ? null : d.templateId,
                title: d.isRest ? 'Rest Day' : (d.title || undefined),
                isRest: !!d.isRest,
                coachNote: String(d.coachNote || '').slice(0, 1000),
                createdAt: Date.now(),
              });
            }
          } else if (type === 'daily') {
            const date = ISO_RE.test(body.date || '') ? body.date : todayISO();
            sched.dailyOverrides = sched.dailyOverrides.filter(e => e.date !== date);
            sched.dailyOverrides.push({
              id: body.id || randomId('day', 6),
              date,
              templateId: body.isRest ? null : (body.templateId || null),
              title: body.isRest ? 'Rest Day' : (body.title || undefined),
              isRest: !!body.isRest,
              coachNote: String(body.coachNote || '').slice(0, 1000),
              prescribedExercises: Array.isArray(body.prescribedExercises) ? body.prescribedExercises : undefined,
              lockCustomExercises: !!body.lockCustomExercises,
              updatedAt: Date.now(),
            });
          } else if (type === 'weekly') {
            const weekday = Number(body.weekday);
            if (weekday < 0 || weekday > 6) {
              json(res, 400, { error: 'weekday 0-6 required' });
              return true;
            }
            const entry = {
              id: body.id || randomId('wk', 6),
              weekday,
              startDate: ISO_RE.test(body.startDate || '') ? body.startDate : todayISO(),
              endDate: ISO_RE.test(body.endDate || '') ? body.endDate : null,
              templateId: body.isRest ? null : (body.templateId || null),
              title: body.isRest ? 'Rest Day' : (body.title || undefined),
              isRest: !!body.isRest,
              coachNote: String(body.coachNote || '').slice(0, 1000),
              updatedAt: Date.now(),
            };
            const idx = sched.weeklyRules.findIndex(r => r.id === entry.id || r.weekday === weekday);
            if (idx >= 0) sched.weeklyRules[idx] = entry;
            else sched.weeklyRules.push(entry);
          } else if (type === 'monthly') {
            const entry = {
              id: body.id || randomId('mo', 6),
              cycleName: String(body.cycleName || 'Monthly Block').slice(0, 80),
              startDate: ISO_RE.test(body.startDate || '') ? body.startDate : todayISO(),
              durationWeeks: Math.max(1, Math.min(16, Number(body.durationWeeks) || 4)),
              weekTemplates: Array.isArray(body.weekTemplates) ? body.weekTemplates : [],
              updatedAt: Date.now(),
            };
            const idx = sched.monthlyCycles.findIndex(m => m.id === entry.id);
            if (idx >= 0) sched.monthlyCycles[idx] = entry;
            else sched.monthlyCycles.push(entry);
          } else {
            json(res, 400, { error: 'invalid schedule type' });
            return true;
          }

          const rec = bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev, schedule: sched });
          return true;
        }

        const delMatch = /^\/schedule\/([A-Za-z0-9_-]+)$/.exec(rest);
        if (delMatch && method === 'DELETE') {
          const entryId = delMatch[1];
          const sched = getStudentSchedule(student.id);
          sched.dailyOverrides = sched.dailyOverrides.filter(e => e.id !== entryId && e.date !== entryId);
          sched.weeklyRules = sched.weeklyRules.filter(e => e.id !== entryId);
          sched.monthlyCycles = sched.monthlyCycles.filter(e => e.id !== entryId);
          const rec = bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev });
          return true;
        }

        if (rest === '/schedule/copy' && method === 'POST') {
          const body = await readBody(req);
          const fromId = body.fromStudentId;
          const src = db.students[fromId];
          if (!src || src.deleted || src.trainerId !== trainer.id) {
            json(res, 404, { error: 'source student not found' });
            return true;
          }
          const srcSched = getStudentSchedule(fromId);
          const copy = JSON.parse(JSON.stringify(srcSched));
          // Assign fresh ids
          copy.dailyOverrides = (copy.dailyOverrides || []).map(e => ({ ...e, id: randomId('day', 6) }));
          copy.weeklyRules = (copy.weeklyRules || []).map(e => ({ ...e, id: randomId('wk', 6) }));
          copy.monthlyCycles = (copy.monthlyCycles || []).map(e => ({ ...e, id: randomId('mo', 6) }));
          db.schedules[student.id] = copy;
          const rec = bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev, schedule: copy });
          return true;
        }

        if (rest === '/data' && method === 'GET') {
          const rec = getStudentStateRecord(student.id, student.unit);
          const sinceRev = url.searchParams.get('sinceRev');
          if (sinceRev != null && Number(sinceRev) === Number(rec.rev)) {
            json(res, 200, { unchanged: true, rev: rec.rev, wid: rec.wid, updatedAt: rec.updatedAt });
            return true;
          }
          const tpl = getTrainerTemplates(trainer.id);
          json(res, 200, {
            student: summarizeStudent(student),
            state: rec.state,
            templates: tpl,
            recentPhotos: extractRecentPhotos(rec.state),
            rev: rec.rev,
            wid: rec.wid,
            updatedAt: rec.updatedAt,
          });
          return true;
        }

        if (rest === '/data' && method === 'PUT') {
          const body = await readBody(req);
          if (!body.state || typeof body.state !== 'object' || Array.isArray(body.state)) {
            json(res, 400, { error: 'state required' });
            return true;
          }
          const rec = getStudentStateRecord(student.id, student.unit);
          rec.state = { ...rec.state, ...body.state };
          bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev, wid: rec.wid, updatedAt: rec.updatedAt });
          return true;
        }

        const wfMatch = /^\/workouts\/([A-Za-z0-9_-]+)\/feedback$/.exec(rest);
        if (wfMatch && method === 'POST') {
          const workoutId = wfMatch[1];
          const body = await readBody(req);
          const text = String(body.text || '').trim().slice(0, 1500);
          const rec = getStudentStateRecord(student.id, student.unit);
          const w = (Array.isArray(rec.state.workouts) ? rec.state.workouts : []).find(x => String(x?.id) === workoutId);
          if (!w) { json(res, 404, { error: 'workout not found' }); return true; }
          w.trainerFeedback = text;
          w.trainerFeedbackAt = Date.now();
          w.trainerFeedbackBy = trainer.name;
          if (!Array.isArray(rec.state.feedbackNotes)) rec.state.feedbackNotes = [];
          rec.state.feedbackNotes.unshift({
            id: randomId('fn', 6),
            author: 'trainer',
            authorName: trainer.name,
            text,
            workoutId,
            date: w.d || todayISO(),
            seenByStudent: false,
            createdAt: Date.now(),
          });
          bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, workout: w, rev: rec.rev });
          return true;
        }

        if (rest === '/notes/seen' && method === 'POST') {
          const rec = getStudentStateRecord(student.id, student.unit);
          for (const n of (Array.isArray(rec.state.feedbackNotes) ? rec.state.feedbackNotes : [])) {
            if (n && n.author === 'student') n.seenByTrainer = true;
          }
          bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev });
          return true;
        }

        if (rest === '/checkins/seen' && method === 'POST') {
          const rec = getStudentStateRecord(student.id, student.unit);
          for (const c of (Array.isArray(rec.state.weeklyCheckIns) ? rec.state.weeklyCheckIns : [])) {
            if (c) c.seenByTrainer = true;
          }
          bumpStudentRev(student.id);
          saveDb();
          json(res, 200, { ok: true, rev: rec.rev });
          return true;
        }
      }

      json(res, 404, { error: 'not found' });
      return true;
    }

    return false;
  }

  return {
    handle,
    getMediaLimits,
    readStudentSession,
    STUDENT_WRITABLE_KEYS,
  };
}
