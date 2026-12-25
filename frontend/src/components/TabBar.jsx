import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useStore } from '../store/useStore.js'
import { useCoaching } from '../store/useCoaching.js'
import { effectiveRoutineIds, effectiveRoutines } from '../lib/history.js'
import { resolvePrescribedEx } from '../lib/starter-programs.js'
import { todayISO } from '../lib/format.js'
import { t } from '../lib/i18n.js'
import Icon from './Icon.jsx'
import Elapsed from './Elapsed.jsx'
import { useConnectionTrouble } from './SyncBanner.jsx'

// Module scope, not TabBar's render body. Declared inside it, `Tab` was a new function on every
// render, so React saw a different component type each time and threw the button away and built a
// fresh one — on a bar that is fixed on screen, and once a second for the whole of a rest. The
// state it took with it is the DOM node itself: focus, the :active tint, any in-flight transition.
function Tab({ active, icon, label, onClick, dot }) {
  return (
    <motion.button
      whileTap={{ scale: 0.88 }}
      whileHover={{ scale: 1.06 }}
      transition={{ type: 'spring', stiffness: 500, damping: 25 }}
      className={active ? 'on' : ''}
      onClick={onClick}
      aria-label={dot ? label + ', ' + t('Connection problem') : undefined}
    >
      <span className="tab-ic"><Icon name={icon} />{dot && <span className="tab-dot" aria-hidden="true" />}</span><span>{label}</span>
    </motion.button>
  )
}

export default function TabBar({ onStart }) {
  const nav = useNavigate()
  const loc = useLocation()
  const S = useStore(s => s.S)
  const user = useStore(s => s.user)
  const isGuest = useStore(s => s.isGuest())
  const role = useCoaching(s => s.role)
  const studentScheduleDays = useCoaching(s => s.studentScheduleDays)
  const beginWorkout = useStore(s => s.beginWorkout)
  const isStudent = role === 'student'
  const isTrainer = role !== 'student'
  // With the connection banner switched off, a sync problem shows as a dot on Home, the tab
  // Settings lives under (#369, #330).
  const trouble = useConnectionTrouble()
  if (!user && !isGuest) return null
  const cur = loc.pathname.split('/')[1] || 'home'
  const on = k => cur === k || (cur === 'history' && k === 'stats') || (cur === 'settings' && k === 'home') || (cur === 'muscles' && k === 'library') || (cur === 'structural-balance' && k === 'stats') || (cur === 'clients' && k === 'home') || (cur === 'schedule' && k === 'plan') || (cur === 'calendar' && k === 'plan')

  const running = !!S.active && cur !== 'workout' && !S.active.editingWorkoutId && !S.active.backfill && S.active.start > 0
  const startWorkout = () => {
    if (!S.active) {
      if (isStudent) {
        const plan = studentScheduleDays?.[todayISO()]
        if (plan && !plan.isEmpty && !plan.isRest && Array.isArray(plan.prescribedExercises) && plan.prescribedExercises.length) {
          const ex = plan.prescribedExercises.map(resolvePrescribedEx).filter(Boolean).map(p => ({ id: p.id, sets: p.sets, reps: p.reps, rest: p.rest, note: p.note }))
          if (typeof beginWorkout === 'function') {
            beginWorkout({ id: plan.templateId || plan.id || `assigned_${todayISO()}`, name: plan.title || 'Assigned Workout', ex, programLocked: true })
          }
          nav('/workout')
          return
        }
      }
      // A weekday can hold several routines; start the combined session if any of them has
      // exercises, otherwise fall through to the picker.
      if (effectiveRoutines(S, todayISO()).some(r => r.ex.length)) { onStart(effectiveRoutineIds(S, todayISO())); return }
    }
    nav('/workout')
  }

  return (
    <nav id="tabbar">
      <Tab active={on('home')} icon="house" label={isTrainer ? t('Clients') : isStudent ? t('Today') : t('Home')} dot={trouble} onClick={() => nav(isTrainer ? '/clients' : '/home')} />
      <Tab active={on('plan')} icon="calendar" label={isStudent ? t('Schedule') : isTrainer ? t('Calendar') : t('Plan')} onClick={() => nav(isStudent ? '/schedule' : isTrainer ? '/calendar' : '/plan')} />
      {/* On the workout screen itself there is nothing to resume, so the button reads as the
          tab it is and stays lit (#29); anywhere else it brings you back to the exercise you
          were on — the marker is kept in S.active.cur and never moves on its own (#21). The
          glyph is always play: start and resume are one concept, and an exercise is a dumbbell.
          A live session you stepped away from shows its running time instead of a word, the
          button still named Resume; a past workout being edited or logged after the fact has no
          clock to run. */}
      <motion.button
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.92 }}
        transition={{ type: 'spring', stiffness: 450, damping: 20 }}
        className={'start' + (S.active ? ' rec' : '') + (S.active && cur === 'workout' ? ' on' : '')}
        onClick={startWorkout}
        aria-label={running ? t('Resume') : undefined}
      >
        <span className="cir"><Icon name="play" /></span>
        {running ? <span className="tab-time"><Elapsed start={S.active.start} /></span>
          : <span>{S.active ? (cur === 'workout' ? t('Workout') : S.active.editingWorkoutId ? t('Edit workout') : t('Resume')) : t('Start')}</span>}
      </motion.button>
      <Tab active={on('stats')} icon="chart" label={t('Stats')} onClick={() => nav('/stats')} />
      <Tab active={on('library')} icon="dumbbell" label={t('Exercises')} onClick={() => nav('/library')} />
    </nav>
  )
}
