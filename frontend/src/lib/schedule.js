// frontend/src/lib/schedule.js
// Date & schedule window helpers shared between TrainerCalendar, StudentHome, and StudentSchedule.

export const WEEKDAYS = [
  { idx: 1, short: 'Mon', label: 'Monday' },
  { idx: 2, short: 'Tue', label: 'Tuesday' },
  { idx: 3, short: 'Wed', label: 'Wednesday' },
  { idx: 4, short: 'Thu', label: 'Thursday' },
  { idx: 5, short: 'Fri', label: 'Friday' },
  { idx: 6, short: 'Sat', label: 'Saturday' },
  { idx: 0, short: 'Sun', label: 'Sunday' },
]

export function pad2(n) { return String(n).padStart(2, '0') }

export function isoToDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function dateToISO(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`
}

export function isoAddDays(iso, delta) {
  const dt = isoToDate(iso)
  dt.setDate(dt.getDate() + delta)
  return dateToISO(dt)
}

export function startOfWeekISO(iso, weekStart = 1) {
  const dow = isoToDate(iso).getDay()
  const diff = (dow - weekStart + 7) % 7
  return isoAddDays(iso, -diff)
}

export function monthGridDays(year, month, weekStart = 1) {
  // month is 0-indexed
  const first = new Date(year, month, 1)
  const firstISO = dateToISO(first)
  const gridStart = startOfWeekISO(firstISO, weekStart)
  const days = []
  for (let i = 0; i < 42; i++) {
    const iso = isoAddDays(gridStart, i)
    const dt = isoToDate(iso)
    days.push({ iso, day: dt.getDate(), inMonth: dt.getMonth() === month })
  }
  return days
}

export function formatShortDate(iso) {
  if (!iso) return ''
  const dt = isoToDate(iso)
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function formatWeekdayShort(iso) {
  if (!iso) return ''
  const dt = isoToDate(iso)
  return dt.toLocaleDateString(undefined, { weekday: 'short' })
}

export function formatMonthTitle(year, month) {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function calcStreak(workouts, todayIso) {
  const dates = new Set((Array.isArray(workouts) ? workouts : []).map(w => w?.d).filter(Boolean))
  let streak = 0
  let cur = todayIso
  if (!dates.has(cur)) {
    cur = isoAddDays(cur, -1)
    if (!dates.has(cur)) return 0
  }
  while (dates.has(cur)) {
    streak += 1
    cur = isoAddDays(cur, -1)
  }
  return streak
}
