// frontend/src/views/ClientDetail.jsx
// Dedicated workspace per student: overview KPIs, schedule preview, workout history &
// trainer feedback replies, Weekly Check-Ins review, Ready to Bump / Plateau Watch List,
// Progress Report Sheet (copy summary + print/PDF), Edit Profile Sheet, Share Access Sheet.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { coachingApi } from '../lib/coaching-api.js'
import { useCoaching } from '../store/useCoaching.js'
import { useUI } from '../store/useUI.js'
import { analyzeLiftProgress } from '../lib/lift-progress.js'
import { buildProgressReportData, buildProgressReportHTML, formatShareSummaryText } from '../lib/progress-report.js'
import { todayISO } from '../lib/format.js'
import StudentShareSheet from '../components/StudentShareSheet.jsx'
import { Button } from '../components/ui.jsx'

function EditProfileSheet({ student, onSaved, close }) {
  const toast = useUI(s => s.toast)
  const [name, setName] = useState(student?.name || '')
  const [goal, setGoal] = useState(student?.goal || '')
  const [unit, setUnit] = useState(student?.unit || 'kg')
  const [status, setStatus] = useState(student?.status || 'active')
  const [notes, setNotes] = useState(student?.notes || '')
  const [busy, setBusy] = useState(false)

  const submit = async (ev) => {
    ev.preventDefault()
    setBusy(true)
    try {
      await coachingApi.updateStudent(student.id, {
        name: name.trim(),
        goal: goal.trim(),
        unit,
        status,
        notes: notes.trim(),
      })
      toast('Profile updated')
      onSaved?.()
      close()
    } catch (e) {
      toast(e.message || 'Could not update profile')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="coach-sheet" onSubmit={submit}>
      <h3 style={{ marginTop: 0 }}>Edit Student Profile</h3>
      <label className="coach-field">
        <span>Display Name</span>
        <input className="input" value={name} onChange={e => setName(e.target.value)} required />
      </label>
      <label className="coach-field">
        <span>Training Goal</span>
        <input className="input" value={goal} onChange={e => setGoal(e.target.value)} />
      </label>
      <div className="coach-form-row">
        <label className="coach-field">
          <span>Unit Preference</span>
          <select className="input" value={unit} onChange={e => setUnit(e.target.value)}>
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lb)</option>
          </select>
        </label>
        <label className="coach-field">
          <span>Status</span>
          <select className="input" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      </div>
      <label className="coach-field">
        <span>Private Coach Notes</span>
        <textarea className="input" rows={3} value={notes} onChange={e => setNotes(e.target.value)} />
      </label>
      <div className="row" style={{ gap: 10, marginTop: 12 }}>
        <Button variant="ghost" type="button" onClick={close}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'}</Button>
      </div>
    </form>
  )
}

function ProgressReportSheet({ report, close }) {
  const toast = useUI(s => s.toast)
  const summaryText = useMemo(() => formatShareSummaryText(report), [report])

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText)
      toast('Progress summary copied!')
    } catch {
      toast('Could not copy automatically')
    }
  }

  const printReport = () => {
    const win = window.open('', '_blank', 'width=840,height=900')
    if (!win) { toast('Allow pop-ups to print/save PDF'); return }
    win.document.open()
    win.document.write(buildProgressReportHTML(report))
    win.document.close()
    setTimeout(() => win.print(), 250)
  }

  return (
    <div className="coach-sheet">
      <h3 style={{ marginTop: 0 }}>Progress Report — {report.studentName}</h3>
      <div className="muted small" style={{ marginBottom: 12 }}>
        Ready to paste into WhatsApp/email or print/save as PDF.
      </div>
      <pre className="coach-report-preview">{summaryText}</pre>
      <div className="row" style={{ gap: 10, marginTop: 12 }}>
        <Button variant="primary" onClick={copySummary}>Copy Summary</Button>
        <Button variant="tinted" onClick={printReport}>Print / PDF</Button>
        <Button variant="ghost" onClick={close}>Close</Button>
      </div>
    </div>
  )
}

export default function ClientDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const openSheet = useUI(s => s.openSheet)
  const toast = useUI(s => s.toast)

  const student = useCoaching(s => s.activeStudent)
  const state = useCoaching(s => s.activeStudentState)
  const photos = useCoaching(s => s.activeStudentPhotos)
  const schedule = useCoaching(s => s.activeStudentSchedule)
  const trainerProfile = useCoaching(s => s.trainerProfile)
  const loading = useCoaching(s => s.activeStudentLoading)
  const selectStudent = useCoaching(s => s.selectStudent)
  const loadOverview = useCoaching(s => s.loadOverview)

  const [replyText, setReplyText] = useState({})
  const [savingReply, setSavingReply] = useState(null)

  useEffect(() => {
    if (id) selectStudent(id)
  }, [id, selectStudent])

  const unit = student?.unit || state?.unit || 'kg'
  const liftProgress = useMemo(() => analyzeLiftProgress(state, unit), [state, unit])
  const workouts = useMemo(
    () => [...(Array.isArray(state?.workouts) ? state.workouts : [])].sort((a, b) => String(b?.d || '').localeCompare(String(a?.d || ''))),
    [state]
  )
  const checkIns = useMemo(() => Array.isArray(state?.weeklyCheckIns) ? state.weeklyCheckIns : [], [state])
  const notes = useMemo(() => Array.isArray(state?.feedbackNotes) ? state.feedbackNotes : [], [state])
  const todayPlan = schedule?.days?.[todayISO()] || null

  const openShare = () => openSheet(close => (
    <StudentShareSheet student={student} onUpdated={() => { selectStudent(id); loadOverview() }} close={close} />
  ))

  const openEdit = () => openSheet(close => (
    <EditProfileSheet student={student} onSaved={() => { selectStudent(id); loadOverview() }} close={close} />
  ))

  const openReport = () => {
    const report = buildProgressReportData({ student, state, trainerProfile })
    openSheet(close => <ProgressReportSheet report={report} close={close} />)
  }

  const sendFeedback = async (workoutId) => {
    const text = (replyText[workoutId] || '').trim()
    if (!text) return
    setSavingReply(workoutId)
    try {
      await coachingApi.sendWorkoutFeedback(id, workoutId, text)
      setReplyText(r => ({ ...r, [workoutId]: '' }))
      toast('Feedback sent to student')
      await selectStudent(id)
    } catch (e) {
      toast(e.message || 'Could not send feedback')
    } finally {
      setSavingReply(null)
    }
  }

  const markCheckInsSeen = async () => {
    try {
      await coachingApi.markCheckInsSeen(id)
      toast('Check-ins marked seen')
      await Promise.all([selectStudent(id), loadOverview()])
    } catch (e) {
      toast(e.message || 'Failed')
    }
  }

  const markNotesSeen = async () => {
    try {
      await coachingApi.markNotesSeen(id)
      toast('Notes marked seen')
      await Promise.all([selectStudent(id), loadOverview()])
    } catch (e) {
      toast(e.message || 'Failed')
    }
  }

  if (loading && !student) {
    return <div className="trainer-page"><div className="card muted">Loading student workspace…</div></div>
  }
  if (!student) {
    return (
      <div className="trainer-page">
        <div className="card coach-empty-box">
          <div>Student not found</div>
          <Button size="sm" variant="primary" onClick={() => nav('/clients')}>Back to Clients</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="trainer-page">
      <div className="hdr coach-hdr">
        <div>
          <button type="button" className="coach-back-link" onClick={() => nav('/clients')}>← Clients Hub</button>
          <h1 style={{ margin: '2px 0' }}>{student.name}</h1>
          <div className="sub">{student.goal || 'No goal set'} · {unit} · {student.adherence}% adherence</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Button size="sm" variant="tinted" icon="calendar" onClick={() => nav(`/calendar?student=${student.id}`)}>Schedule</Button>
          <Button size="sm" variant="tinted" onClick={openReport}>Progress Report</Button>
          <Button size="sm" variant="tinted" onClick={openEdit}>Edit Profile</Button>
          <Button size="sm" variant="primary" onClick={openShare}>Share Access</Button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="coach-kpi-grid">
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{student.adherence}%</div>
          <div className="coach-kpi-lbl">Weekly Adherence</div>
        </div>
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{student.totalWorkouts ?? workouts.length}</div>
          <div className="coach-kpi-lbl">Total Workouts</div>
        </div>
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{photos.length}</div>
          <div className="coach-kpi-lbl">Progress Photos</div>
        </div>
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{student.missedThisWeek ?? 0}</div>
          <div className="coach-kpi-lbl">Missed This Week</div>
        </div>
      </div>

      {/* Today's Assigned Plan */}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="row between">
          <div>
            <div className="small muted">Today’s Assigned Plan</div>
            <h3 style={{ margin: '4px 0' }}>
              {todayPlan && !todayPlan.isEmpty
                ? (todayPlan.isRest ? 'Rest Day' : todayPlan.title)
                : 'Nothing scheduled today'}
            </h3>
          </div>
          <Button size="sm" variant="tinted" onClick={() => nav(`/calendar?student=${student.id}`)}>Open Calendar</Button>
        </div>
        {todayPlan?.coachNote && <div className="small muted" style={{ marginTop: 6 }}>Coach note: {todayPlan.coachNote}</div>}
      </div>

      {/* Lift Progression & Plateau Watch List */}
      <div className="coach-two-col" style={{ marginTop: 14 }}>
        <div className="card">
          <h4 className="sec" style={{ marginTop: 0 }}>🚀 Ready to Bump</h4>
          {liftProgress.readyToBump.length === 0 ? (
            <div className="small muted">No lifts flagged ready for a load bump yet.</div>
          ) : (
            <div className="list">
              {liftProgress.readyToBump.slice(0, 5).map(l => (
                <div key={l.id} className="item">
                  <div className="grow">
                    <div className="tt capitalize">{l.name}</div>
                    <div className="ss tabular-nums">{l.lastWeight} {l.unit} × {l.lastReps} → suggest {l.suggestedWeight} {l.unit}</div>
                  </div>
                  <span className="coach-badge coach-badge-green">Bump</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <h4 className="sec" style={{ marginTop: 0 }}>⚠️ Plateau Watch List</h4>
          {liftProgress.stalled.length === 0 ? (
            <div className="small muted">All tracked lifts are progressing smoothly.</div>
          ) : (
            <div className="list">
              {liftProgress.stalled.slice(0, 5).map(l => (
                <div key={l.id} className="item">
                  <div className="grow">
                    <div className="tt capitalize">{l.name}</div>
                    <div className="ss tabular-nums">{l.lastWeight} {l.unit} × {l.lastReps} ({l.spanPct >= 0 ? '+' : ''}{l.spanPct}%)</div>
                  </div>
                  <span className="coach-badge coach-badge-orange">Stalled</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Weekly Check-Ins */}
      <div className="card" style={{ marginTop: 14 }}>
        <div className="row between" style={{ marginBottom: 8 }}>
          <h4 className="sec" style={{ margin: 0 }}>Weekly Check-Ins ({checkIns.length})</h4>
          {checkIns.some(c => !c.seenByTrainer) && (
            <Button size="sm" variant="ghost" onClick={markCheckInsSeen}>Mark seen</Button>
          )}
        </div>
        {checkIns.length === 0 ? (
          <div className="small muted">No weekly check-ins submitted yet.</div>
        ) : (
          <div className="list">
            {checkIns.slice(0, 6).map(ci => (
              <div key={ci.id} className="item">
                <div className="grow">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="tt">{ci.date}</span>
                    {!ci.seenByTrainer && <span className="coach-badge coach-badge-cyan">New</span>}
                  </div>
                  <div className="ss tabular-nums">
                    Sleep {ci.sleep}/5 · Soreness {ci.soreness}/5 · Energy {ci.energy}/5
                    {ci.weight != null ? ` · ${ci.weight} ${unit}` : ''}
                    {ci.waist != null ? ` · Waist ${ci.waist} cm` : ''}
                  </div>
                  {ci.note && <div className="small" style={{ marginTop: 4 }}>{ci.note}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Student Notes */}
      {notes.filter(n => n.author === 'student').length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <div className="row between" style={{ marginBottom: 8 }}>
            <h4 className="sec" style={{ margin: 0 }}>Student Notes</h4>
            {notes.some(n => n.author === 'student' && !n.seenByTrainer) && (
              <Button size="sm" variant="ghost" onClick={markNotesSeen}>Mark seen</Button>
            )}
          </div>
          <div className="list">
            {notes.filter(n => n.author === 'student').slice(0, 6).map(n => (
              <div key={n.id} className="item">
                <div className="grow">
                  <div className="tt">{n.text}</div>
                  <div className="ss">{n.date}{!n.seenByTrainer ? ' · Unread' : ''}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Workout History & Feedback */}
      <div className="card" style={{ marginTop: 14 }}>
        <h4 className="sec" style={{ marginTop: 0 }}>Recent Workouts & Feedback</h4>
        {workouts.length === 0 ? (
          <div className="small muted">No completed workouts logged yet.</div>
        ) : (
          <div className="list">
            {workouts.slice(0, 10).map(w => (
              <div key={w.id} className="item coach-workout-item">
                <div className="row between" style={{ width: '100%' }}>
                  <div>
                    <div className="tt">{w.name || 'Workout'}</div>
                    <div className="ss">{w.d} · {(w.ex || []).length} exercises</div>
                  </div>
                  {w.trainerFeedback && <span className="coach-badge coach-badge-green">Reviewed</span>}
                </div>
                {w.trainerFeedback && (
                  <div className="coach-feedback-bubble small">
                    <strong>Coach:</strong> {w.trainerFeedback}
                  </div>
                )}
                <div className="coach-reply-row">
                  <input
                    className="input"
                    placeholder="Leave coaching feedback for this session…"
                    value={replyText[w.id] || ''}
                    onChange={e => setReplyText(r => ({ ...r, [w.id]: e.target.value }))}
                  />
                  <Button
                    size="sm"
                    variant="tinted"
                    disabled={savingReply === w.id || !(replyText[w.id] || '').trim()}
                    onClick={() => sendFeedback(w.id)}
                  >
                    Send
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick links to preserved ArachGym tools */}
      <div className="card" style={{ marginTop: 14 }}>
        <h4 className="sec" style={{ marginTop: 0 }}>Client Analytics & Tools</h4>
        <div className="coach-btn-grid">
          <Button size="sm" variant="ghost" onClick={() => nav('/stats')}>Stats & Trends</Button>
          <Button size="sm" variant="ghost" onClick={() => nav('/muscles')}>Muscles & Recovery</Button>
          <Button size="sm" variant="ghost" onClick={() => nav('/structural-balance')}>Structural Balance</Button>
          <Button size="sm" variant="ghost" onClick={() => nav('/measurements')}>Measurements</Button>
          <Button size="sm" variant="ghost" onClick={() => nav('/progress-photos')}>Progress Photos ({photos.length})</Button>
          <Button size="sm" variant="ghost" onClick={() => nav('/history')}>Full History</Button>
        </div>
      </div>
    </div>
  )
}
