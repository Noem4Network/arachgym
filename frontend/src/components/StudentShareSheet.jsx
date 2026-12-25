// frontend/src/components/StudentShareSheet.jsx
// QR code (lean-qr), copyable invite link, PIN reveal/copy, Rotate Link / Reset PIN, Revoke Link.
import { useState } from 'react'
import { coachingApi } from '../lib/coaching-api.js'
import { useUI } from '../store/useUI.js'
import QrCanvas from './QrCanvas.jsx'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'

export function buildInviteUrl(token) {
  if (!token) return ''
  const base = window.location.origin + window.location.pathname
  return `${base}?invite=${encodeURIComponent(token)}`
}

export default function StudentShareSheet({ student, initialToken, initialPin, onUpdated, close }) {
  const toast = useUI(s => s.toast)
  const [token, setToken] = useState(initialToken || '')
  const [pin, setPin] = useState(initialPin || '')
  const [showPin, setShowPin] = useState(!!initialPin)
  const [customPin, setCustomPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [revoked, setRevoked] = useState(!!student?.linkRevoked)

  const inviteUrl = buildInviteUrl(token)

  const copy = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${label} copied`)
    } catch {
      toast('Could not copy automatically')
    }
  }

  const handleRotate = async (resetPin = true, rotateLink = true) => {
    setBusy(true)
    try {
      const payload = { resetPin, rotateLink }
      if (resetPin && /^\d{4,6}$/.test(customPin.trim())) payload.pin = customPin.trim()
      const res = await coachingApi.rotateInvite(student.id, payload)
      if (res.inviteToken) setToken(res.inviteToken)
      if (res.pin) { setPin(res.pin); setShowPin(true); setCustomPin('') }
      setRevoked(false)
      toast(resetPin && rotateLink ? 'Link rotated & PIN reset' : resetPin ? 'PIN reset' : 'Invite link rotated')
      onUpdated?.()
    } catch (e) {
      toast(e.message || 'Could not update invite')
    } finally {
      setBusy(false)
    }
  }

  const handleRevoke = async () => {
    setBusy(true)
    try {
      await coachingApi.revokeInvite(student.id)
      setRevoked(true)
      setToken('')
      toast('Invite link revoked. Active student sessions signed out.')
      onUpdated?.()
    } catch (e) {
      toast(e.message || 'Could not revoke link')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="coach-sheet">
      <div className="row between" style={{ marginBottom: 8 }}>
        <h3 style={{ margin: 0 }}>Share Access — {student?.name}</h3>
        {revoked && <span className="coach-badge coach-badge-red">Revoked</span>}
      </div>
      <div className="muted small" style={{ marginBottom: 14 }}>
        Students open the link or scan the QR code and enter their 4–6 digit PIN. No email or password signup required.
      </div>

      {inviteUrl ? (
        <div className="coach-qr-box">
          <div className="coach-qr-frame">
            <QrCanvas value={inviteUrl} size={184} />
          </div>
          <div className="coach-copy-row">
            <input className="input" readOnly value={inviteUrl} aria-label="Invite link" />
            <Button size="sm" variant="primary" onClick={() => copy(inviteUrl, 'Invite link')}>Copy</Button>
          </div>
        </div>
      ) : (
        <div className="card coach-empty-box">
          <Icon name="lock" />
          <div className="small muted">
            {revoked
              ? 'This student’s invite link is revoked. Generate a new link below to restore access.'
              : 'For security, existing invite links and PINs are hashed and cannot be viewed again. Rotate to generate a new link or PIN.'}
          </div>
        </div>
      )}

      {pin && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="row between">
            <div>
              <div className="small muted">One-Time Student PIN</div>
              <div className="coach-pin-readout tabular-nums">{showPin ? pin : '••••••'}</div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <Button size="sm" variant="ghost" onClick={() => setShowPin(v => !v)}>
                {showPin ? 'Hide' : 'Reveal'}
              </Button>
              <Button size="sm" variant="tinted" onClick={() => copy(pin, 'PIN')}>Copy PIN</Button>
            </div>
          </div>
          <div className="dim small" style={{ marginTop: 6 }}>
            Share this PIN with your student now — it is salted and hashed on the server after saving.
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 12 }}>
        <div className="small muted" style={{ marginBottom: 8 }}>Custom PIN for reset (optional, 4–6 digits)</div>
        <input
          className="input tabular-nums"
          inputMode="numeric"
          maxLength={6}
          placeholder="Leave blank for random 4-digit PIN"
          value={customPin}
          onChange={e => setCustomPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <div className="coach-btn-grid" style={{ marginTop: 10 }}>
          <Button size="sm" variant="tinted" disabled={busy} onClick={() => handleRotate(true, true)}>
            Rotate Link & PIN
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => handleRotate(true, false)}>
            Reset PIN Only
          </Button>
          <Button size="sm" variant="danger" disabled={busy || revoked} onClick={handleRevoke}>
            Revoke Link
          </Button>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <Button variant="primary" onClick={close}>Done</Button>
      </div>
    </div>
  )
}
