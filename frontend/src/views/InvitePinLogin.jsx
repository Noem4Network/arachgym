// frontend/src/views/InvitePinLogin.jsx
// Student mini-profile sign-in via trainer invite link/QR + 4–6 digit PIN.
import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { coachingApi } from '../lib/coaching-api.js'
import { storeStudentToken, useCoaching } from '../store/useCoaching.js'
import { setRemoteAuth } from '../lib/api.js'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import ArachGymLogo from '../components/ArachGymLogo.jsx'
import { Button } from '../components/ui.jsx'

export default function InvitePinLogin({ token, onCancel }) {
  const applyMePayload = useCoaching(s => s.applyMePayload)
  const setInviteToken = useCoaching(s => s.setInviteToken)
  const loadMySchedule = useCoaching(s => s.loadMySchedule)
  const startPolling = useCoaching(s => s.startPolling)
  const setUser = useStore(s => s.setUser)
  const pullState = useStore(s => s.pullState)
  const toast = useUI(s => s.toast)

  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pin, setPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    coachingApi.inviteMeta(token)
      .then(res => {
        if (!alive) return
        setMeta(res)
        setTimeout(() => inputRef.current?.focus(), 180)
      })
      .catch(e => {
        if (!alive) return
        setError(e.message || 'This invite link is invalid or has been revoked.')
      })
      .finally(() => { if (alive) setLoading(false) })
    const exitToTrainer = async () => {
    try { await coachingApi.studentLogout() } catch {}
    storeStudentToken('')
    setRemoteAuth('', null)
    useCoaching.getState().setInviteToken(null)
    useCoaching.getState().clearCoaching()
    onCancel?.()
  }

  return () => { alive = false }
  }, [token])

  const submit = async (ev) => {
    ev?.preventDefault()
    if (!/^\d{4,6}$/.test(pin)) {
      setError('Enter your 4–6 digit PIN.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await coachingApi.verifyPin(token, pin)
      if (res.token) {
        storeStudentToken(res.token)
        setRemoteAuth('', res.token)
      }
      applyMePayload({
        role: 'student',
        studentProfile: res.studentProfile,
      })
      setInviteToken(null)
      setUser({ id: res.studentProfile.id, name: res.studentProfile.name, role: 'student' })
      await Promise.allSettled([pullState(), loadMySchedule()])
      startPolling()
      toast(`Welcome, ${res.studentProfile.name}!`)
    } catch (e) {
      setError(e.message || 'Incorrect PIN')
      setPin('')
      inputRef.current?.focus()
    } finally {
      setSubmitting(false)
    }
  }

  const exitToTrainer = async () => {
    try { await coachingApi.studentLogout() } catch {}
    storeStudentToken('')
    setRemoteAuth('', null)
    useCoaching.getState().setInviteToken(null)
    useCoaching.getState().clearCoaching()
    onCancel?.()
  }

  return (
    <div className="narrow coach-invite-wrap">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}
      >
        <ArachGymLogo size={84} variant="badge" />
      </motion.div>
      <h1 className="coach-brand-title">
        <span style={{ color: '#fff' }}>Arach</span>
        <span style={{ color: '#00E5FF' }}>Gym</span>
      </h1>

      {loading ? (
        <div className="card" style={{ marginTop: 18 }}>
          <div className="muted">Loading your coaching invite…</div>
        </div>
      ) : error && !meta ? (
        <div className="card" style={{ marginTop: 18, textAlign: 'center' }}>
          <div style={{ color: 'var(--red)', fontWeight: 600, marginBottom: 8 }}>Invite Unavailable</div>
          <div className="muted small" style={{ marginBottom: 14 }}>{error}</div>
          <Button variant="ghost" onClick={exitToTrainer}>Go to Trainer Sign-In</Button>
        </div>
      ) : (
        <form className="card coach-pin-card" onSubmit={submit}>
          <div className="small muted">{meta?.trainerName || 'Your Coach'} invited you</div>
          <h2 style={{ margin: '6px 0 4px' }}>Welcome, {meta?.studentName}</h2>
          <div className="small muted" style={{ marginBottom: 18 }}>
            Enter your 4–6 digit PIN to open your personalized training plan.
          </div>

          <input
            ref={inputRef}
            className="input coach-pin-input tabular-nums"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••"
            value={pin}
            onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-label="4 to 6 digit PIN"
          />

          {error && <div className="coach-error-text">{error}</div>}

          <div style={{ height: 14 }} />
          <Button variant="primary" type="submit" disabled={submitting || pin.length < 4}>
            {submitting ? 'Checking PIN…' : 'Open My Plan'}
          </Button>
          <div style={{ height: 8 }} />
          <Button variant="ghost" size="sm" type="button" onClick={exitToTrainer}>
            Trainer Sign-In Instead
          </Button>
        </form>
      )}
    </div>
  )
}
