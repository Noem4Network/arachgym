// frontend/src/views/TrainerHome.jsx
// Clients Hub: KPIs (including Needs attention), search & filter roster,
// inline attention indicators, Mark seen actions, and New Student creation sheet.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { coachingApi } from '../lib/coaching-api.js'
import { useCoaching } from '../store/useCoaching.js'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import StudentShareSheet from '../components/StudentShareSheet.jsx'
import { Button } from '../components/ui.jsx'
import Icon from '../components/Icon.jsx'

function NewStudentSheet({ templates, onCreated, close }) {
  const toast = useUI(s => s.toast)
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [unit, setUnit] = useState('kg')
  const [pin, setPin] = useState('')
  const [startingTemplateId, setStartingTemplateId] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (ev) => {
    ev.preventDefault()
    if (!name.trim()) { toast('Enter the student’s name'); return }
    setBusy(true)
    try {
      const tpl = (templates?.routines || []).find(r => r.id === startingTemplateId)
      const res = await coachingApi.createStudent({
        name: name.trim(),
        goal: goal.trim(),
        unit,
        pin: /^\d{4,6}$/.test(pin.trim()) ? pin.trim() : undefined,
        startingTemplateId: startingTemplateId || undefined,
        startingTemplateName: tpl?.name || undefined,
      })
      toast(`Created ${res.student.name}`)
      close()
      onCreated(res)
    } catch (e) {
      toast(e.message || 'Could not create student')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="coach-sheet" onSubmit={submit}>
      <h3 style={{ marginTop: 0 }}>New Student Mini-Profile</h3>
      <div className="muted small" style={{ marginBottom: 14 }}>
        Creates a PIN-protected profile with a unique invite link and QR code.
      </div>
      <label className="coach-field">
        <span>Student Name</span>
        <input className="input" placeholder="e.g. Alex Rivera" value={name} onChange={e => setName(e.target.value)} autoFocus />
      </label>
      <label className="coach-field">
        <span>Training Goal</span>
        <input className="input" placeholder="e.g. Build strength, lose 5 kg" value={goal} onChange={e => setGoal(e.target.value)} />
      </label>
      <div className="coach-form-row">
        <label className="coach-field">
          <span>Units</span>
          <select className="input" value={unit} onChange={e => setUnit(e.target.value)}>
            <option value="kg">Kilograms (kg)</option>
            <option value="lb">Pounds (lb)</option>
          </select>
        </label>
        <label className="coach-field">
          <span>Custom PIN (optional)</span>
          <input
            className="input tabular-nums"
            inputMode="numeric"
            maxLength={6}
            placeholder="Random 4-digit"
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
        </label>
      </div>
      {(templates?.routines || []).length > 0 && (
        <label className="coach-field">
          <span>Assign Starting Workout Today (optional)</span>
          <select className="input" value={startingTemplateId} onChange={e => setStartingTemplateId(e.target.value)}>
            <option value="">None — assign later on calendar</option>
            {templates.routines.map(r => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
      )}
      <div className="row" style={{ gap: 10, marginTop: 14 }}>
        <Button variant="ghost" type="button" onClick={close}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create & Share Invite'}
        </Button>
      </div>
    </form>
  )
}

export default function TrainerHome() {
  const nav = useNavigate()
  const openSheet = useUI(s => s.openSheet)
  const toast = useUI(s => s.toast)

  const roster = useCoaching(s => s.roster)
  const isGuest = useStore(s => s.isGuest())
  const user = useStore(s => s.user)
  const kpis = useCoaching(s => s.kpis)
  const recentActivity = useCoaching(s => s.recentActivity)
  const templates = useCoaching(s => s.templates)
  const overviewLoading = useCoaching(s => s.overviewLoading)
  const loadOverview = useCoaching(s => s.loadOverview)
  const loadTemplates = useCoaching(s => s.loadTemplates)
  const selectStudent = useCoaching(s => s.selectStudent)

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('active') // active | attention | all | archived

  useEffect(() => {
    loadOverview()
    loadTemplates()
  }, [loadOverview, loadTemplates])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return roster.filter(s => {
      if (filter === 'active' && s.status === 'archived') return false
      if (filter === 'archived' && s.status !== 'archived') return false
      if (filter === 'attention' && (!s.needsAttention || s.status === 'archived')) return false
      if (q && !`${s.name} ${s.goal} ${s.todayWorkout || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [roster, query, filter])

  const openNewStudent = () => {
    openSheet(close => (
      <NewStudentSheet
        templates={templates}
        close={close}
        onCreated={async (res) => {
          await loadOverview()
          openSheet(closeShare => (
            <StudentShareSheet
              student={res.student}
              initialToken={res.inviteToken}
              initialPin={res.pin}
              onUpdated={loadOverview}
              close={closeShare}
            />
          ))
        }}
      />
    ))
  }

  const openShare = (student, ev) => {
    ev.stopPropagation()
    openSheet(close => (
      <StudentShareSheet student={student} onUpdated={loadOverview} close={close} />
    ))
  }

  const markNotesSeen = async (student, ev) => {
    ev.stopPropagation()
    try {
      await coachingApi.markNotesSeen(student.id)
      toast(`Marked ${student.name}'s notes as seen`)
      loadOverview()
    } catch (e) {
      toast(e.message || 'Failed')
    }
  }

  const openClient = async (student) => {
    await selectStudent(student.id)
    nav(`/clients/${student.id}`)
  }

  return (
    <div className="trainer-page">
      <div className="hdr coach-hdr">
        <div>
          <h1>Clients Hub</h1>
          <div className="sub">Manage your coaching roster, schedules, and check-ins</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Button size="sm" variant="tinted" icon="calendar" onClick={() => nav('/calendar')}>Calendar</Button>
          <Button size="sm" variant="primary" icon="plus" onClick={openNewStudent}>New Student</Button>
        </div>
      </div>

      {/* KPI strip */}
      {isGuest && !user && (
        <div className="card" style={{ marginTop: 10, borderColor: 'rgba(0, 229, 255, 0.35)' }}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div className="small">
              <strong>Local Preview / Guest Mode:</strong> Sign in with a trainer account while the backend API is running (<code>node api/server.js</code> on port 3000) to create students, generate QR invites, and sync schedules.
            </div>
          </div>
        </div>
      )}
      <div className="coach-kpi-grid">
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{kpis?.totalActive ?? 0}</div>
          <div className="coach-kpi-lbl">Active Clients</div>
        </div>
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{kpis?.workoutsThisWeek ?? 0}</div>
          <div className="coach-kpi-lbl">Workouts This Week</div>
        </div>
        <div className="card coach-kpi">
          <div className="coach-kpi-val tabular-nums">{kpis?.completedToday ?? 0}/{kpis?.scheduledToday ?? 0}</div>
          <div className="coach-kpi-lbl">Today’s Sessions</div>
        </div>
        <div
          className={'card coach-kpi coach-kpi-clickable' + ((kpis?.needsAttention ?? 0) > 0 ? ' coach-kpi-alert' : '')}
          onClick={() => setFilter('attention')}
          role="button"
          tabIndex={0}
        >
          <div className="coach-kpi-val tabular-nums">{kpis?.needsAttention ?? 0}</div>
          <div className="coach-kpi-lbl">Needs Attention</div>
        </div>
      </div>

      {/* Search + filter bar */}
      <div className="coach-toolbar">
        <div className="search" style={{ flex: 1 }}>
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
          <input
            className="input"
            placeholder="Search clients by name, goal, or today's workout…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <div className="chips">
          {[
            ['active', 'Active'],
            ['attention', `Attention${kpis?.needsAttention ? ` (${kpis.needsAttention})` : ''}`],
            ['all', 'All'],
            ['archived', 'Archived'],
          ].map(([k, lbl]) => (
            <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Roster list */}
      <div className="list coach-roster">
        {overviewLoading && !roster.length && (
          <div className="card muted small">Loading your client roster…</div>
        )}
        {!overviewLoading && filtered.length === 0 && (
          <div className="card coach-empty-box">
            <Icon name="person" />
            <div style={{ fontWeight: 600 }}>
              {roster.length === 0 ? 'No students yet' : 'No clients match this filter'}
            </div>
            <div className="small muted">
              {roster.length === 0
                ? 'Create your first student mini-profile to generate a QR code and PIN.'
                : 'Try switching filters or clearing your search.'}
            </div>
            {roster.length === 0 && (
              <Button size="sm" variant="primary" icon="plus" onClick={openNewStudent}>Create First Student</Button>
            )}
          </div>
        )}
        {filtered.map(s => (
          <div key={s.id} className="item coach-client-row" onClick={() => openClient(s)} role="button" tabIndex={0}>
            <div className="coach-avatar">{(s.name || '?').slice(0, 2).toUpperCase()}</div>
            <div className="grow">
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span className="tt">{s.name}</span>
                {s.status === 'archived' && <span className="coach-badge coach-badge-dim">Archived</span>}
                {s.linkRevoked && <span className="coach-badge coach-badge-red">Revoked</span>}
                {s.unreadCheckIns > 0 && <span className="coach-badge coach-badge-cyan">{s.unreadCheckIns} Check-In</span>}
                {s.unreadNotes > 0 && <span className="coach-badge coach-badge-orange">{s.unreadNotes} Note</span>}
                {s.missedThisWeek > 0 && <span className="coach-badge coach-badge-red">{s.missedThisWeek} Missed</span>}
              </div>
              <div className="ss">
                {s.goal || 'No goal set'} ·{' '}
                {s.todayWorkout
                  ? `Today: ${s.todayWorkout}${s.todayCompleted ? ' ✓' : ''}`
                  : s.todayIsRest ? 'Today: Rest' : 'No workout today'}
                {s.lastWorkoutDate ? ` · Last: ${s.lastWorkoutDate}` : ''}
              </div>
            </div>
            <div className="coach-row-right">
              <div className="coach-adh tabular-nums">{s.adherence}%</div>
              <div className="dim small">adherence</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {s.unreadNotes > 0 && (
                <Button size="sm" variant="ghost" onClick={ev => markNotesSeen(s, ev)}>Mark seen</Button>
              )}
              <Button size="sm" variant="tinted" onClick={ev => openShare(s, ev)}>Share</Button>
            </div>
          </div>
        ))}
      </div>

      {/* Recent activity */}
      {recentActivity.length > 0 && (
        <div className="card" style={{ marginTop: 18 }}>
          <h4 className="sec" style={{ marginTop: 0 }}>Recent Activity</h4>
          <div className="list">
            {recentActivity.slice(0, 8).map((a, i) => (
              <div
                key={`${a.type}_${a.id || i}`}
                className="item"
                style={{ cursor: 'pointer' }}
                onClick={() => nav(`/clients/${a.studentId}`)}
              >
                <div className="grow">
                  <div className="tt">{a.studentName} — {a.title}</div>
                  <div className="ss">{a.type === 'checkin' ? 'Weekly Check-In' : 'Workout Logged'} · {a.date}</div>
                </div>
                {a.unread && <span className="coach-badge coach-badge-cyan">New</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
