// frontend/src/views/TrainerCalendar.jsx
// Day, Week, and Month schedule calendar supporting daily overrides, repeating weekly rules,
// WeeklySplitSheet, CopyScheduleSheet, rest days, and coaching notes.
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { coachingApi } from '../lib/coaching-api.js'
import { useCoaching } from '../store/useCoaching.js'
import { useUI } from '../store/useUI.js'
import { todayISO } from '../lib/format.js'
import { WEEKDAYS, formatMonthTitle, formatShortDate, isoAddDays, monthGridDays, startOfWeekISO } from '../lib/schedule.js'
import { Button } from '../components/ui.jsx'

function AssignDaySheet({ studentId, date, existing, templates, onSaved, close }) {
  const toast = useUI(s => s.toast)
  const [templateId, setTemplateId] = useState(existing?.templateId || '')
  const [isRest, setIsRest] = useState(!!existing?.isRest)
  const [coachNote, setCoachNote] = useState(existing?.coachNote || '')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      const tpl = templates.find(t => t.id === templateId)
      await coachingApi.saveStudentSchedule(studentId, {
        type: 'daily',
        date,
        templateId: isRest ? null : (templateId || null),
        title: isRest ? 'Rest Day' : tpl?.name,
        isRest,
        coachNote,
      })
      toast(`Updated ${date}`)
      onSaved()
      close()
    } catch (e) {
      toast(e.message || 'Could not save day')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!existing?.id) return
    setBusy(true)
    try {
      await coachingApi.deleteScheduleEntry(studentId, existing.id)
      toast('Entry cleared')
      onSaved()
      close()
    } catch (e) {
      toast(e.message || 'Failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="coach-sheet">
      <h3 style={{ marginTop: 0 }}>Assign {formatShortDate(date)} ({date})</h3>
      <label className="coach-check-row">
        <input type="checkbox" checked={isRest} onChange={e => setIsRest(e.target.checked)} />
        <span>Mark as Rest Day</span>
      </label>
      {!isRest && (
        <label className="coach-field">
          <span>Routine Template</span>
          <select className="input" value={templateId} onChange={e => setTemplateId(e.target.value)}>
            <option value="">Choose a template…</option>
            {templates.map(t => <option key={t.id} value={t.id}>{t.name} ({(t.ex || []).length} ex)</option>)}
          </select>
        </label>
      )}
      <label className="coach-field">
        <span>Coaching Note / Cues</span>
        <textarea className="input" rows={3} placeholder="Tempo, warm-up cues, target RPE…" value={coachNote} onChange={e => setCoachNote(e.target.value)} />
      </label>
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        {existing?.id && existing?.source === 'daily' && (
          <Button variant="danger" size="sm" disabled={busy} onClick={remove}>Clear Override</Button>
        )}
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={busy || (!isRest && !templateId)} onClick={save}>Save Day</Button>
      </div>
    </div>
  )
}

function WeeklySplitSheet({ studentId, templates, onSaved, close }) {
  const toast = useUI(s => s.toast)
  const [startDate, setStartDate] = useState(todayISO())
  const [mapping, setMapping] = useState({})
  const [replaceExisting, setReplaceExisting] = useState(true)
  const [busy, setBusy] = useState(false)

  const apply = async () => {
    setBusy(true)
    try {
      const days = WEEKDAYS.map(w => {
        const val = mapping[w.idx] || ''
        if (val === '__rest__') return { weekday: w.idx, isRest: true }
        const tpl = templates.find(t => t.id === val)
        return val ? { weekday: w.idx, templateId: val, title: tpl?.name } : { weekday: w.idx }
      })
      await coachingApi.saveStudentSchedule(studentId, {
        type: 'weekly-split',
        startDate,
        replaceExisting,
        days,
      })
      toast('Weekly split applied!')
      onSaved()
      close()
    } catch (e) {
      toast(e.message || 'Could not apply weekly split')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="coach-sheet">
      <h3 style={{ marginTop: 0 }}>Weekly Split Builder</h3>
      <div className="muted small" style={{ marginBottom: 12 }}>
        Assign an entire repeating weekly program onto this student’s calendar in one step.
      </div>
      <label className="coach-field">
        <span>Start Date</span>
        <input className="input" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
      </label>
      <label className="coach-check-row" style={{ marginBottom: 10 }}>
        <input type="checkbox" checked={replaceExisting} onChange={e => setReplaceExisting(e.target.checked)} />
        <span>Replace existing weekly rules</span>
      </label>
      <div className="list">
        {WEEKDAYS.map(w => (
          <div key={w.idx} className="item">
            <div style={{ width: 92, fontWeight: 600 }}>{w.label}</div>
            <select
              className="input"
              value={mapping[w.idx] || ''}
              onChange={e => setMapping(m => ({ ...m, [w.idx]: e.target.value }))}
            >
              <option value="">Unscheduled</option>
              <option value="__rest__">Rest Day</option>
              {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="row" style={{ gap: 10, marginTop: 14 }}>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={busy} onClick={apply}>Apply Weekly Split</Button>
      </div>
    </div>
  )
}

function CopyScheduleSheet({ targetStudentId, roster, onCopied, close }) {
  const toast = useUI(s => s.toast)
  const sources = roster.filter(s => s.id !== targetStudentId)
  const [fromId, setFromId] = useState(sources[0]?.id || '')
  const [busy, setBusy] = useState(false)

  const copy = async () => {
    if (!fromId) return
    setBusy(true)
    try {
      await coachingApi.copySchedule(targetStudentId, fromId)
      toast('Schedule copied!')
      onCopied()
      close()
    } catch (e) {
      toast(e.message || 'Could not copy schedule')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="coach-sheet">
      <h3 style={{ marginTop: 0 }}>Copy Schedule From Another Client</h3>
      {sources.length === 0 ? (
        <div className="small muted">No other clients available to copy from.</div>
      ) : (
        <label className="coach-field">
          <span>Source Student</span>
          <select className="input" value={fromId} onChange={e => setFromId(e.target.value)}>
            {sources.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      <div className="row" style={{ gap: 10, marginTop: 14 }}>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" disabled={busy || !fromId} onClick={copy}>Copy Schedule</Button>
      </div>
    </div>
  )
}

export default function TrainerCalendar() {
  const [params, setParams] = useSearchParams()
  const openSheet = useUI(s => s.openSheet)

  const roster = useCoaching(s => s.roster)
  const templates = useCoaching(s => s.templates)
  const activeStudentId = useCoaching(s => s.activeStudentId)
  const loadOverview = useCoaching(s => s.loadOverview)
  const loadTemplates = useCoaching(s => s.loadTemplates)

  const selectedId = params.get('student') || activeStudentId || roster[0]?.id || ''
  const [view, setView] = useState('week') // day | week | month
  const [anchor, setAnchor] = useState(todayISO())
  const [schedule, setSchedule] = useState(null)

  useEffect(() => {
    loadOverview()
    loadTemplates()
  }, [loadOverview, loadTemplates])

  const anchorDate = useMemo(() => new Date(anchor + 'T00:00:00'), [anchor])
  const range = useMemo(() => {
    if (view === 'day') return { from: anchor, to: anchor }
    if (view === 'week') {
      const ws = startOfWeekISO(anchor, 1)
      return { from: ws, to: isoAddDays(ws, 6) }
    }
    const grid = monthGridDays(anchorDate.getFullYear(), anchorDate.getMonth(), 1)
    return { from: grid[0].iso, to: grid[grid.length - 1].iso }
  }, [view, anchor, anchorDate])

  const refresh = async () => {
    if (!selectedId) return
    const res = await coachingApi.getStudentSchedule(selectedId, range.from, range.to)
    setSchedule(res)
  }

  useEffect(() => {
    refresh()
  }, [selectedId, range.from, range.to])

  const stepAnchor = (dir) => {
    if (view === 'day') setAnchor(a => isoAddDays(a, dir))
    else if (view === 'week') setAnchor(a => isoAddDays(a, dir * 7))
    else {
      const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1)
      setAnchor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
    }
  }

  const openDay = (iso) => {
    if (!selectedId) return
    const existing = schedule?.days?.[iso]
    openSheet(close => (
      <AssignDaySheet
        studentId={selectedId}
        date={iso}
        existing={existing?.isEmpty ? null : existing}
        templates={templates?.routines || []}
        onSaved={refresh}
        close={close}
      />
    ))
  }

  const dayList = useMemo(() => {
    if (view === 'day') return [anchor]
    if (view === 'week') return Array.from({ length: 7 }, (_, i) => isoAddDays(range.from, i))
    return monthGridDays(anchorDate.getFullYear(), anchorDate.getMonth(), 1).map(x => x.iso)
  }, [view, anchor, range.from, anchorDate])

  return (
    <div className="trainer-page">
      <div className="hdr coach-hdr">
        <div>
          <h1>Schedule Calendar</h1>
          <div className="sub">Assign daily overrides, repeating weekly splits, and coaching cues</div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select
            className="input"
            style={{ width: 'auto', minWidth: 160 }}
            value={selectedId}
            onChange={e => setParams({ student: e.target.value })}
          >
            {roster.length === 0 && <option value="">No students yet</option>}
            {roster.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <Button size="sm" variant="tinted" disabled={!selectedId} onClick={() => openSheet(close => (
            <WeeklySplitSheet studentId={selectedId} templates={templates?.routines || []} onSaved={refresh} close={close} />
          ))}>
            Weekly Split
          </Button>
          <Button size="sm" variant="ghost" disabled={!selectedId || roster.length < 2} onClick={() => openSheet(close => (
            <CopyScheduleSheet targetStudentId={selectedId} roster={roster} onCopied={refresh} close={close} />
          ))}>
            Copy From…
          </Button>
        </div>
      </div>

      <div className="coach-toolbar">
        <div className="chips">
          {['day', 'week', 'month'].map(v => (
            <button key={v} className={'chip capitalize' + (view === v ? ' on' : '')} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Button size="sm" variant="ghost" onClick={() => stepAnchor(-1)}>←</Button>
          <Button size="sm" variant="ghost" onClick={() => setAnchor(todayISO())}>Today</Button>
          <span className="small" style={{ fontWeight: 600 }}>
            {view === 'month' ? formatMonthTitle(anchorDate.getFullYear(), anchorDate.getMonth()) : `${formatShortDate(range.from)} – ${formatShortDate(range.to)}`}
          </span>
          <Button size="sm" variant="ghost" onClick={() => stepAnchor(1)}>→</Button>
        </div>
      </div>

      <div className={view === 'month' ? 'coach-month-grid' : view === 'week' ? 'coach-week-grid' : 'coach-day-stack'}>
        {dayList.map(iso => {
          const d = schedule?.days?.[iso]
          const isToday = iso === todayISO()
          return (
            <button
              key={iso}
              type="button"
              className={'coach-cal-cell' + (isToday ? ' is-today' : '') + (d?.completed ? ' is-done' : '') + (d?.isRest ? ' is-rest' : '')}
              onClick={() => openDay(iso)}
            >
              <div className="coach-cal-date">
                <span>{formatShortDate(iso)}</span>
                {d?.completed && <span className="coach-badge coach-badge-green">Done</span>}
              </div>
              {d && !d.isEmpty ? (
                <div className="coach-cal-body">
                  <div className="coach-cal-title">{d.isRest ? 'Rest Day' : d.title}</div>
                  {d.source && <div className="dim small capitalize">{d.source}</div>}
                  {d.coachNote && view !== 'month' && <div className="small muted">{d.coachNote}</div>}
                </div>
              ) : (
                <div className="dim small">+ Assign</div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
