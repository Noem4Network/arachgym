// frontend/src/lib/student-launch.js
// Single shared launcher for starting a student's trainer-assigned workout of the day.
// Used by BOTH StudentHome ("Start Today's Workout") and TabBar (center Start button)
// so both buttons behave identically and launch the real move-by-move Workout runner.
import { useStore } from '../store/useStore.js'
import { useCoaching } from '../store/useCoaching.js'
import { useUI } from '../store/useUI.js'
import { resolvePrescribedEx } from './starter-programs.js'
import { lastEntryFor } from './history.js'
import { todayISO } from './format.js'

function parseTargetReps(reps) {
  if (typeof reps === 'number' && Number.isFinite(reps)) return reps
  const s = String(reps || '').trim()
  const m = s.match(/(\d+)/)
  return m ? Number(m[1]) : 10
}

function makeUid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}

export function getStudentTodayPlan() {
  const days = useCoaching.getState().studentScheduleDays || {}
  return days[todayISO()] || null
}

export function startStudentTodayWorkout({ nav, toast } = {}) {
  const store = useStore.getState()
  const S = store.S

  // If a workout is already active, jump straight back into it.
  if (S.active) {
    nav?.('/workout')
    return true
  }

  const plan = getStudentTodayPlan()
  if (!plan || plan.isEmpty || plan.isRest) {
    toast?.(plan?.isRest ? 'Today is a rest day.' : 'No workout assigned by your trainer today.')
    nav?.('/schedule')
    return false
  }

  const prescribed = (Array.isArray(plan.prescribedExercises) ? plan.prescribedExercises : [])
    .map(resolvePrescribedEx)
    .filter(Boolean)

  if (!prescribed.length) {
    toast?.('Your trainer has not added exercises to today’s plan yet.')
    nav?.('/schedule')
    return false
  }

  const entries = prescribed.map(p => {
    const setCount = Math.max(1, Number(p.sets) || 3)
    const targetReps = parseTargetReps(p.reps)
    const prev = lastEntryFor(S, p.id)
    const prevSets = Array.isArray(prev?.sets) ? prev.sets.filter(x => x && !x.warmup) : []
    const fallbackW = prevSets.length ? (Number(prevSets[prevSets.length - 1]?.w) || 0) : 0

    const sets = Array.from({ length: setCount }, (_, i) => {
      const prevSet = prevSets[i]
      return {
        w: prevSet?.w != null ? Number(prevSet.w) : fallbackW,
        r: targetReps,
        done: false,
      }
    })

    return {
      id: p.id,
      rid: plan.templateId || plan.id || 'assigned',
      note: p.note || '',
      rest: Number(p.rest) || S.restSec || 90,
      target: { sets: setCount, reps: targetReps, repsRange: String(p.reps || targetReps) },
      planned: { sets: setCount, reps: targetReps, repsRange: String(p.reps || targetReps), weight: fallbackW || undefined },
      sets,
      programLocked: true,
    }
  })

  store.update(s => {
    s.active = {
      id: makeUid(),
      d: todayISO(),
      start: Date.now(),
      routineIds: plan.templateId ? [plan.templateId] : [],
      name: plan.title || 'Assigned Workout',
      bw: null,
      cur: 0,
      entries,
      programLocked: true,
      coachNote: plan.coachNote || '',
      workoutView: s.workoutView || 'cards',
    }
  })

  useUI.getState().stopRest()
  nav?.('/workout')
  return true
}
