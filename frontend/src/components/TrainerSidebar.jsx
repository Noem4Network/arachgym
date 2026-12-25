// frontend/src/components/TrainerSidebar.jsx
// Persistent desktop left sidebar (>= 1024px) for the Trainer Studio workspace
// with active-client context switcher.
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useCoaching } from '../store/useCoaching.js'
import ArachGymLogo from './ArachGymLogo.jsx'
import Icon from './Icon.jsx'

const NAV_ITEMS = [
  { to: '/clients', icon: 'person', label: 'Clients', match: p => p.startsWith('/clients') || p === '/home' || p === '/' },
  { to: '/calendar', icon: 'calendar', label: 'Calendar', match: p => p.startsWith('/calendar') },
  { to: '/templates', icon: 'list', label: 'Templates', match: p => p.startsWith('/templates') },
  { to: '/library', icon: 'dumbbell', label: 'Library', match: p => p.startsWith('/library') || p.startsWith('/muscles') },
  { to: '/settings', icon: 'gear', label: 'Settings', match: p => p.startsWith('/settings') || p.startsWith('/admin') },
]

export default function TrainerSidebar() {
  const nav = useNavigate()
  const loc = useLocation()
  const trainerProfile = useCoaching(s => s.trainerProfile)
  const roster = useCoaching(s => s.roster)
  const activeStudentId = useCoaching(s => s.activeStudentId)
  const activeStudent = useCoaching(s => s.activeStudent)
  const selectStudent = useCoaching(s => s.selectStudent)

  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('ag_sidebar_collapsed') === '1' } catch { return false }
  })

  useEffect(() => {
    document.body.classList.toggle('trainer-sidebar-collapsed', collapsed)
    try { localStorage.setItem('ag_sidebar_collapsed', collapsed ? '1' : '0') } catch {}
    return () => document.body.classList.remove('trainer-sidebar-collapsed')
  }, [collapsed])

  const activeClients = roster.filter(s => s.status !== 'archived')

  const handleClientSwitch = async (id) => {
    if (!id) {
      await selectStudent(null)
      nav('/clients')
      return
    }
    await selectStudent(id)
    nav(`/clients/${id}`)
  }

  return (
    <>
      {collapsed && (
        <button
          type="button"
          className="trainer-sidebar-expand"
          onClick={() => setCollapsed(false)}
          aria-label="Open navigation sidebar"
          title="Open sidebar"
        >
          <Icon name="list" />
        </button>
      )}
      <aside className={'trainer-sidebar' + (collapsed ? ' is-collapsed' : '')} aria-label="Trainer studio navigation">
        <div className="trainer-brand-row">
          <div className="trainer-brand" onClick={() => nav('/clients')} role="button" tabIndex={0}>
            <ArachGymLogo size={34} variant="badge" />
            <div>
              <div className="trainer-wordmark">
                <span>Arach</span><span className="accent">Gym</span>
              </div>
              <div className="trainer-studio-sub">{trainerProfile?.studioName || 'Coach Studio'}</div>
            </div>
          </div>
          <button
            type="button"
            className="trainer-collapse-btn"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Full screen"
          >
            «
          </button>
        </div>

      <div className="trainer-client-switcher">
        <label className="trainer-switch-label" htmlFor="trainer-client-select">Active Client</label>
        <select
          id="trainer-client-select"
          className="input trainer-select"
          value={activeStudentId || ''}
          onChange={e => handleClientSwitch(e.target.value)}
        >
          <option value="">All Clients ({activeClients.length})</option>
          {activeClients.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {activeStudent && (
          <div className="trainer-active-meta">
            <span>{activeStudent.adherence ?? 0}% adherence</span>
            <span>·</span>
            <span>{activeStudent.unit || 'kg'}</span>
          </div>
        )}
      </div>

      <nav className="trainer-nav">
        {NAV_ITEMS.map(item => {
          const active = item.match(loc.pathname)
          return (
            <button
              key={item.to}
              type="button"
              className={'trainer-nav-item' + (active ? ' is-active' : '')}
              onClick={() => nav(item.to)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {activeStudent && (
        <div className="trainer-quick-links">
          <div className="trainer-switch-label">Inspecting: {activeStudent.name}</div>
          <button type="button" className="trainer-mini-link" onClick={() => nav(`/clients/${activeStudent.id}`)}>
            Overview
          </button>
          <button type="button" className="trainer-mini-link" onClick={() => nav(`/calendar?student=${activeStudent.id}`)}>
            Schedule Calendar
          </button>
          <button type="button" className="trainer-mini-link" onClick={() => nav('/stats')}>
            Stats & Progress
          </button>
          <button type="button" className="trainer-mini-link" onClick={() => nav('/progress-photos')}>
            Progress Photos
          </button>
          <button type="button" className="trainer-mini-link" onClick={() => nav('/measurements')}>
            Measurements
          </button>
        </div>
      )}
      </aside>
    </>
  )
}
