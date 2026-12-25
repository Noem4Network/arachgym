// frontend/src/views/TrainerTemplates.jsx
// Master Routine Templates library owned by the trainer. Editing a template triggers
// live template sync on the backend (bumping every owned student's revision).
import { useEffect, useState } from 'react'
import { useCoaching } from '../store/useCoaching.js'
import { useUI } from '../store/useUI.js'
import { STARTER_PROGRAMS, mergeStarterProgram } from '../lib/starter-programs.js'
import { EXDB } from '../lib/exercises.js'
import { TOP_IDS, topNoteOf } from '../lib/top-exercises.js'
import { Button } from '../components/ui.jsx'

function TemplateEditorSheet({ initial, onSave, close }) {
  const toast = useUI(s => s.toast)
  const [name, setName] = useState(initial?.name || '')
  const [exercises, setExercises] = useState(initial?.ex || [])
  const [search, setSearch] = useState('')
  const [onlyTop, setOnlyTop] = useState(true)

  const candidates = EXDB.filter(e => {
    if (!search.trim() && onlyTop && !TOP_IDS.has(e.id)) return false
    if (search.trim() && !e.n.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  }).slice(0, 24)

  const addEx = (exObj) => {
    if (exercises.some(x => x.id === exObj.id)) return
    setExercises(list => [...list, {
      id: exObj.id,
      name: exObj.n,
      sets: 3,
      reps: '8-12',
      rest: 90,
      note: topNoteOf(exObj.id),
    }])
  }

  const updateEx = (idx, patch) => {
    setExercises(list => list.map((x, i) => i === idx ? { ...x, ...patch } : x))
  }

  const removeEx = (idx) => {
    setExercises(list => list.filter((_, i) => i !== idx))
  }

  const save = () => {
    if (!name.trim()) { toast('Enter a template name'); return }
    onSave({
      id: initial?.id || `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(),
      ex: exercises,
      updatedAt: Date.now(),
    })
    close()
  }

  return (
    <div className="coach-sheet">
      <h3 style={{ marginTop: 0 }}>{initial ? 'Edit Master Template' : 'New Master Template'}</h3>
      <label className="coach-field">
        <span>Template Name</span>
        <input className="input" placeholder="e.g. Push A (Hypertrophy)" value={name} onChange={e => setName(e.target.value)} />
      </label>

      <h4 className="sec">Assigned Exercises ({exercises.length})</h4>
      {exercises.length === 0 ? (
        <div className="small muted" style={{ marginBottom: 10 }}>Add exercises from the catalogue below.</div>
      ) : (
        <div className="list" style={{ marginBottom: 12 }}>
          {exercises.map((e, i) => (
            <div key={e.id} className="item coach-tpl-ex-row">
              <div className="grow">
                <div className="tt capitalize">{e.name}</div>
                <div className="coach-form-row" style={{ marginTop: 6 }}>
                  <input className="input tabular-nums" type="number" min={1} max={12} value={e.sets} onChange={ev => updateEx(i, { sets: Number(ev.target.value) || 3 })} aria-label="Sets" />
                  <input className="input" value={e.reps} onChange={ev => updateEx(i, { reps: ev.target.value })} placeholder="8-12" aria-label="Reps" />
                  <input className="input" value={e.note || ''} onChange={ev => updateEx(i, { note: ev.target.value })} placeholder="Coach cue…" aria-label="Coach cue" />
                </div>
              </div>
              <Button size="sm" variant="danger" onClick={() => removeEx(i)}>Remove</Button>
            </div>
          ))}
        </div>
      )}

      <div className="row between" style={{ marginBottom: 8 }}>
        <h4 className="sec" style={{ margin: 0 }}>Add Exercise</h4>
        <div className="chips">
          <button className={'chip' + (onlyTop ? ' on' : '')} onClick={() => setOnlyTop(true)}>Top picks</button>
          <button className={'chip' + (!onlyTop ? ' on' : '')} onClick={() => setOnlyTop(false)}>All</button>
        </div>
      </div>
      <input className="input" placeholder="Search all exercises…" value={search} onChange={e => setSearch(e.target.value)} />
      <div className="coach-picker-list">
        {candidates.map(c => (
          <button key={c.id} type="button" className="coach-picker-item" onClick={() => addEx(c)}>
            <span className="capitalize">{c.n}</span>
            <span className="dim small">{c.bp} · +</span>
          </button>
        ))}
      </div>

      <div className="row" style={{ gap: 10, marginTop: 14 }}>
        <Button variant="ghost" onClick={close}>Cancel</Button>
        <Button variant="primary" onClick={save}>Save Template</Button>
      </div>
    </div>
  )
}

export default function TrainerTemplates() {
  const openSheet = useUI(s => s.openSheet)
  const toast = useUI(s => s.toast)
  const templates = useCoaching(s => s.templates)
  const loadTemplates = useCoaching(s => s.loadTemplates)
  const saveTemplates = useCoaching(s => s.saveTemplates)
  const [busy, setBusy] = useState(false)

  useEffect(() => { loadTemplates() }, [loadTemplates])

  const routines = templates?.routines || []

  const upsertTemplate = async (tpl) => {
    setBusy(true)
    try {
      const exists = routines.some(r => r.id === tpl.id)
      const nextRoutines = exists ? routines.map(r => r.id === tpl.id ? tpl : r) : [...routines, tpl]
      await saveTemplates({ routines: nextRoutines, customEx: templates?.customEx || [] })
      toast('Template saved & synced to assigned students')
    } catch (e) {
      toast(e.message || 'Could not save template')
    } finally {
      setBusy(false)
    }
  }

  const deleteTemplate = async (id) => {
    setBusy(true)
    try {
      await saveTemplates({ routines: routines.filter(r => r.id !== id), customEx: templates?.customEx || [] })
      toast('Template deleted')
    } catch (e) {
      toast(e.message || 'Could not delete template')
    } finally {
      setBusy(false)
    }
  }

  const importStarter = async (program) => {
    setBusy(true)
    try {
      const { routines: nextRoutines, added } = mergeStarterProgram(routines, program)
      await saveTemplates({ routines: nextRoutines, customEx: templates?.customEx || [] })
      toast(`Added ${added.length} routines from ${program.name}`)
    } catch (e) {
      toast(e.message || 'Could not import program')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="trainer-page">
      <div className="hdr coach-hdr">
        <div>
          <h1>Master Templates</h1>
          <div className="sub">Reusable routines — edits automatically sync to assigned student calendars</div>
        </div>
        <Button size="sm" variant="primary" icon="plus" onClick={() => openSheet(close => <TemplateEditorSheet onSave={upsertTemplate} close={close} />)}>
          New Template
        </Button>
      </div>

      {/* Starter Programs */}
      <div className="card" style={{ marginBottom: 14 }}>
        <h4 className="sec" style={{ marginTop: 0 }}>Starter Programs</h4>
        <div className="coach-three-col">
          {STARTER_PROGRAMS.map(p => (
            <div key={p.id} className="coach-starter-card">
              <div style={{ fontWeight: 700 }}>{p.name}</div>
              <div className="small muted" style={{ margin: '4px 0 10px' }}>{p.description}</div>
              <Button size="sm" variant="tinted" disabled={busy} onClick={() => importStarter(p)}>
                Import {p.routines.length} Routines
              </Button>
            </div>
          ))}
        </div>
      </div>

      {/* Saved Master Templates */}
      <div className="list">
        {routines.length === 0 ? (
          <div className="card coach-empty-box">
            <div style={{ fontWeight: 600 }}>No master templates yet</div>
            <div className="small muted">Import a Starter Program above or build your own reusable routine.</div>
          </div>
        ) : (
          routines.map(r => (
            <div key={r.id} className="item">
              <div className="grow">
                <div className="tt">{r.name}</div>
                <div className="ss">{(r.ex || []).length} exercises · {(r.ex || []).slice(0, 3).map(e => e.name).join(', ')}</div>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <Button size="sm" variant="tinted" onClick={() => openSheet(close => <TemplateEditorSheet initial={r} onSave={upsertTemplate} close={close} />)}>
                  Edit
                </Button>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => deleteTemplate(r.id)}>
                  Delete
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
