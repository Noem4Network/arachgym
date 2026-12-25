// frontend/src/views/StudentSchedule.jsx
// Read-only Day / Week / Month schedule browser for students showing trainer-assigned workouts.
import { useEffect, useMemo, useState } from 'react'
import { useCoaching } from '../store/useCoaching.js'
import { todayISO } from '../lib/format.js'
import { formatMonthTitle, formatShortDate, isoAddDays, monthGridDays, startOfWeekISO } from '../lib/schedule.js'
import { resolvePrescribedEx } from '../lib/starter-programs.js'
import { Button } from '../components/ui.jsx'

export default function StudentSchedule() {
  const days = useCoaching(s => s.studentScheduleDays)
  const loadMySchedule = useCoaching(s => s.loadMySchedule)

  const [view, setView] = useState('week')
  const [anchor, setAnchor] = useState(todayISO())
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

  useEffect(() => {
    loadMySchedule(range.from, range.to)
  }, [range.from, range.to, loadMySchedule])

  const stepAnchor = (dir) => {
    if (view === 'day') setAnchor(a => isoAddDays(a, dir))
    else if (view === 'week') setAnchor(a => isoAddDays(a, dir * 7))
    else {
      const d = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + dir, 1)
      setAnchor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
    }
  }

  const dayList = useMemo(() => {
    if (view === 'day') return [anchor]
    if (view === 'week') return Array.from({ length: 7 }, (_, i) => isoAddDays(range.from, i))
    return monthGridDays(anchorDate.getFullYear(), anchorDate.getMonth(), 1).map(x => x.iso)
  }, [view, anchor, range.from, anchorDate])

  return (
    <div className="student-page">
      <div className="hdr">
        <div>
          <h1>My Schedule</h1>
          <div className="sub">Trainer-assigned plan (read-only)</div>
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
          const d = days?.[iso]
          const isToday = iso === todayISO()
          const exList = (d?.prescribedExercises || []).map(resolvePrescribedEx).filter(Boolean)
          return (
            <div key={iso} className={'coach-cal-cell coach-cal-readonly' + (isToday ? ' is-today' : '') + (d?.completed ? ' is-done' : '') + (d?.isRest ? ' is-rest' : '')}>
              <div className="coach-cal-date">
                <span>{formatShortDate(iso)}</span>
                {d?.completed && <span className="coach-badge coach-badge-green">Done</span>}
              </div>
              {d && !d.isEmpty ? (
                <div className="coach-cal-body">
                  <div className="coach-cal-title">{d.isRest ? 'Rest Day' : d.title}</div>
                  {d.coachNote && view !== 'month' && <div className="small muted">{d.coachNote}</div>}
                  {view === 'day' && exList.length > 0 && (
                    <ul className="coach-ex-bullets">
                      {exList.map(x => <li key={x.id} className="capitalize">{x.name} — {x.sets}×{x.reps}</li>)}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="dim small">Unscheduled</div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
