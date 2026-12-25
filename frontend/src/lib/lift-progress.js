// frontend/src/lib/lift-progress.js
// Analyzes a student's logged sets over time to identify lifts that are:
// - readyToBump: consistently hitting strong weight/reps for 2+ sessions
// - stalled: flat or declining over 3+ recent sessions
// - progressing: trending upward normally

import { EXIDX } from './exercises.js'

function parseBestSet(exEntry) {
  const sets = Array.isArray(exEntry?.sets) ? exEntry.sets : []
  let best = null
  for (const s of sets) {
    if (!s || s.done === false) continue
    const w = Number(s.w ?? s.weight ?? 0)
    const r = Number(s.r ?? s.reps ?? 0)
    if (!Number.isFinite(w) || !Number.isFinite(r) || (w <= 0 && r <= 0)) continue
    const e1rm = w > 0 ? w * (1 + r / 30) : r
    if (!best || e1rm > best.e1rm) best = { w, r, e1rm }
  }
  return best
}

export function analyzeLiftProgress(state, unit = 'kg') {
  const workouts = Array.isArray(state?.workouts) ? state.workouts : []
  const sorted = [...workouts].sort((a, b) => String(a?.d || '').localeCompare(String(b?.d || '')))
  const byEx = new Map()

  for (const w of sorted) {
    for (const ex of (Array.isArray(w?.ex) ? w.ex : [])) {
      if (!ex?.id) continue
      const best = parseBestSet(ex)
      if (!best) continue
      if (!byEx.has(ex.id)) byEx.set(ex.id, [])
      byEx.get(ex.id).push({ date: w.d, ...best })
    }
  }

  const readyToBump = []
  const stalled = []
  const progressing = []

  for (const [id, sessions] of byEx.entries()) {
    if (sessions.length < 2) continue
    const name = EXIDX[id]?.n || id.replace(/_/g, ' ')
    const recent = sessions.slice(-4)
    const last = recent[recent.length - 1]
    const prev = recent[recent.length - 2]
    const deltaPct = prev.e1rm > 0 ? ((last.e1rm - prev.e1rm) / prev.e1rm) * 100 : 0

    const item = {
      id,
      name,
      unit,
      sessionsCount: sessions.length,
      lastDate: last.date,
      lastWeight: last.w,
      lastReps: last.r,
      lastE1rm: Math.round(last.e1rm * 10) / 10,
      prevE1rm: Math.round(prev.e1rm * 10) / 10,
      deltaPct: Math.round(deltaPct * 10) / 10,
    }

    if (recent.length >= 3) {
      const oldest = recent[0]
      const spanPct = oldest.e1rm > 0 ? ((last.e1rm - oldest.e1rm) / oldest.e1rm) * 100 : 0
      if (Math.abs(spanPct) <= 1.2 || spanPct < -1.5) {
        stalled.push({ ...item, spanPct: Math.round(spanPct * 10) / 10 })
        continue
      }
    }

    if (last.r >= 10 && last.w >= prev.w && deltaPct >= 0) {
      const bump = unit === 'lb' ? 5 : 2.5
      readyToBump.push({ ...item, suggestedWeight: Math.round((last.w + bump) * 10) / 10 })
    } else if (deltaPct >= 0) {
      progressing.push(item)
    }
  }

  readyToBump.sort((a, b) => b.sessionsCount - a.sessionsCount)
  stalled.sort((a, b) => a.spanPct - b.spanPct)
  progressing.sort((a, b) => b.deltaPct - a.deltaPct)

  return { readyToBump, stalled, progressing }
}
