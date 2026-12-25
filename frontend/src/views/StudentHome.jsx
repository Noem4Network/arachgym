// frontend/src/views/StudentHome.jsx
// Student mini-profile Today view: assigned workout, weekly strip, streak, coach notes,
// trainer feedback, quick actions, and structured Weekly Check-In sheet.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useCoaching, storeStudentToken } from '../store/useCoaching.js'
import { setRemoteAuth } from '../lib/api.js'
import { useUI } from '../store/useUI.js'
import { coachingApi } from '../lib/coaching-api.js'
import { todayISO } from '../lib/format.js'
import { calcStreak, formatShortDate, formatWeekdayShort, isoAddDays, startOfWeekISO } from '../lib/schedule.js'
import { resolvePrescribedEx } from '../lib/starter-programs.js'
import { Thumb } from '../components/Media.jsx'
import { Button } from '../components/ui.jsx'

function WeeklyCheckInSheet({ unit, onSubmitted, close }) {
  const toast = useUI(s => s.toast)
  const [sleep, setSleep] = useState(4)
  const [soreness, setSoreness] = useState(2)
  const [energy, setEnergy] = useState(4)
  const [weight, setWeight] = useState('')
  const [waist, setWaist] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (ev) => {
    ev.preventDefault()
    setBusy(true)
    try {
      await coachingApi.submitCheckIn({
        sleep,
        soreness,
        energy,
        weight: weight ? Number(weight) : null,
        waist: waist ? Number(waist) : null,
        note,
      })
      toast('Weekly check-in sent to your coach!')
      onSubmitted?.()
      close()
    } catch (e) {
      toast(e.message || 'Could not submit check-in')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="coach-sheet" onSubmit={submit}>
      <h3 style={{ marginTop: 0 }}>Weekly Check-In</h3>
      <div className="muted small" style={{ marginBottom: 12 }}>
        Share your recovery, weight, and waist measurement directly with your coach.
      </div>
      {[['Sleep Quality (1–5)', sleep, setSleep], ['Soreness (1–5)', soreness, setSoreness], ['Energy Level (1–5)', energy, setEnergy]].map(([lbl, val, setter]) => (
        <div key={lbl} className="coach-field">
          <span>{lbl}: <strong>{val}/5</strong></span>
          <div className="chips">
            {[1, 2, 3, 4, 5].map(n => (
              <button key={n} type="button" className={'chip' + (val === n ? ' on' : '')} onClick={() => setter(n)}>{n}</button>
            ))}
          </div>
        </div>
      ))}
      <div className="coach-form-row">
        <label className="coach-field">
          <span>Weight ({unit})</span>
          <input className="input tabular-nums" type="number" step="0.1" value={weight} onChange={e => setWeight(e.target.value)} placeholder="Optional" />
        </label>
        <label className="coach-field">
          <span>Waist (cm)</span>
          <input className="input tabular-nums" type="number" step="0.1" value={waist} onChange={e => setWaist(e.target.value)} placeholder="Optional" />
        </label>
      </div>
      <label className="coach-field">
        <span>Note for Your Coach</span>
        <textarea className="input" rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="How did this week feel? Any pain or wins?" />
      </label>
      <div className="row" style={{ gap: 10, marginTop: 12 }}>
        <Button variant="ghost" type="button" onClick={close}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Submit Check-In'}</Button>
      </div>
    </form>
  )
}

export default function StudentHome() {
  const nav = useNavigate()
  const openSheet = useUI(s => s.openSheet)
  const toast = useUI(s => s.toast)

  const S = useStore(s => s.S)
  const pullState = useStore(s => s.pullState)
  const beginWorkout = useStore(s => s.beginWorkout)

  const studentProfile = useCoaching(s => s.studentProfile)
  const scheduleDays = useCoaching(s => s.studentScheduleDays)
  const loadMySchedule = useCoaching(s => s.loadMySchedule)
  const clearCoaching = useCoaching(s => s.clearCoaching)
  const setUser = useStore(s => s.setUser)

  const handleStudentSignOut = async () => {
    try { await coachingApi.studentLogout() } catch {}
    storeStudentToken('')
    setRemoteAuth('', null)
    clearCoaching()
    setUser(null)
    nav('/home')
  }

  useEffect(() => {
    loadMySchedule()
  }, [loadMySchedule])

  const today = todayISO()
  const todayPlan = scheduleDays?.[today] || null
  const wkStart = startOfWeekISO(today, 1)
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => isoAddDays(wkStart, i)), [wkStart])
  const streak = useMemo(() => calcStreak(S.workouts, today), [S.workouts, today])
  const latestFeedback = useMemo(
    () => (Array.isArray(S.feedbackNotes) ? S.feedbackNotes : []).find(n => n?.author === 'trainer'),
    [S.feedbackNotes]
  )
  const prescribedList = useMemo(
    () => (todayPlan?.prescribedExercises || []).map(resolvePrescribedEx).filter(Boolean),
    [todayPlan]
  )

  const startTodayWorkout = () => {
    if (!todayPlan || todayPlan.isEmpty || todayPlan.isRest) {
      nav('/schedule')
      return
    }
    if (typeof beginWorkout === 'function') {
      const r = {
        id: todayPlan.templateId || todayPlan.id || `assigned_${today}`,
        name: todayPlan.title || 'Assigned Workout',
        ex: prescribedList.map(p => ({ id: p.id, sets: p.sets, reps: p.reps, rest: p.rest, note: p.note })),
        programLocked: true,
      }
      beginWorkout(r)
      nav('/workout')
    } else {
      toast('Opening workout…')
      nav('/workout')
    }
  }

  return (
    <div className="student-page">
      <div className="hdr">
        <div>
          <div className="small muted">{studentProfile?.studioName || 'ArachGym Coaching'}</div>
          <h1>Hi, {studentProfile?.name || 'Athlete'}</h1>
          <div className="sub">{streak > 0 ? `${streak}-day streak · ` : ''}{formatShortDate(today)}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Button size="sm" variant="tinted" onClick={() => openSheet(close => (
            <WeeklyCheckInSheet
              unit={studentProfile?.unit || S.unit || 'kg'}
              onSubmitted={() => { pullState(); loadMySchedule() }}
              close={close}
            />
          ))}>
            Check-In
          </Button>
          <Button size="sm" variant="ghost" onClick={handleStudentSignOut}>Sign out</Button>
        </div>
      </div>

      {/* Weekly strip */}
      <div className="coach-week-strip">
        {weekDays.map(iso => {
          const d = scheduleDays?.[iso]
          const isToday = iso === today
          return (
            <button
              key={iso}
              type="button"
              className={'coach-strip-day' + (isToday ? ' is-today' : '') + (d?.completed ? ' is-done' : '')}
              onClick={() => nav('/schedule')}
            >
              <span className="dim small">{formatWeekdayShort(iso)}</span>
              <span className="tabular-nums" style={{ fontWeight: 700 }}>{iso.slice(8)}</span>
              <span className="coach-strip-dot">{d?.completed ? '✓' : d?.isRest ? '–' : d && !d.isEmpty ? '•' : ''}</span>
            </button>
          )
        })}
      </div>

      {/* Today's assigned session */}
      <div className="card coach-today-card">
        <div className="row between">
          <div>
            <div className="small muted">Today’s Assigned Plan</div>
            <h2 style={{ margin: '4px 0' }}>
              {todayPlan && !todayPlan.isEmpty
                ? (todayPlan.isRest ? 'Rest Day' : todayPlan.title)
                : 'No workout assigned today'}
            </h2>
          </div>
          {todayPlan?.completed && <span className="coach-badge coach-badge-green">Completed</span>}
        </div>
        {todayPlan?.coachNote && (
          <div className="coach-feedback-bubble small" style={{ marginTop: 8 }}>
            <strong>Coach note:</strong> {todayPlan.coachNote}
          </div>
        )}
        {prescribedList.length > 0 && (
          <div className="list" style={{ marginTop: 12 }}>
            {prescribedList.slice(0, 6).map(item => (
              <div key={item.id} className="item">
                {item.exObj && <Thumb ex={item.exObj} />}
                <div className="grow">
                  <div className="tt capitalize">{item.name}</div>
                  <div className="ss tabular-nums">{item.sets} sets × {item.reps}{item.note ? ` · ${item.note}` : ''}</div>
                </div>
              </div>
            ))}
          </div>
        )}
        <div style={{ marginTop: 14 }}>
          {todayPlan && !todayPlan.isEmpty && !todayPlan.isRest ? (
            <Button variant="primary" icon="play" onClick={startTodayWorkout}>
              {todayPlan.completed ? 'View / Log Again' : 'Start Today’s Workout'}
            </Button>
          ) : (
            <Button variant="tinted" onClick={() => nav('/schedule')}>View Full Schedule</Button>
          )}
        </div>
      </div>

      {/* Feedback from trainer */}
      {latestFeedback && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="small muted">Feedback from trainer</div>
          <div style={{ marginTop: 6 }}>{latestFeedback.text}</div>
          <div className="dim small" style={{ marginTop: 4 }}>{latestFeedback.date}</div>
        </div>
      )}

      {/* Quick actions */}
      <div className="coach-btn-grid" style={{ marginTop: 14 }}>
        <Button size="sm" variant="tinted" onClick={() => nav('/measurements')}>Measurements</Button>
        <Button size="sm" variant="tinted" onClick={() => nav('/progress-photos')}>Progress Photos</Button>
        <Button size="sm" variant="tinted" onClick={() => nav('/stats')}>My Progress</Button>
        <Button size="sm" variant="tinted" onClick={() => nav('/schedule')}>Full Schedule</Button>
      </div>
    </div>
  )
}
