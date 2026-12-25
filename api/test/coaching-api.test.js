import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createCoachingApi, STUDENT_WRITABLE_KEYS } from '../coaching-api.js'

function startTestServer(api) {
  return new Promise(resolve => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1')
      const handled = await api.handle(req, res, url)
      if (!handled) {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'unhandled' }))
      }
    })
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, base: `http://127.0.0.1:${addr.port}` })
    })
  })
}

async function reqJson(base, p, opts = {}) {
  const res = await fetch(base + p, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
  })
  const data = await res.json()
  return { status: res.status, data }
}

test('full trainer -> student invite/PIN -> schedule -> checkin -> delta sync flow', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-coaching-test-'))
  let currentTrainer = { id: 'tr_1', name: 'Coach Alex' }
  const coaching = createCoachingApi({
    dataDir: tmp,
    origin: 'http://localhost:8080',
    getTrainerUser: req => req.headers['x-test-trainer'] ? currentTrainer : null,
    isAdminUser: () => true,
  })
  const { server, base } = await startTestServer(coaching)
  try {
    // 1. Create student mini-profile
    const created = await reqJson(base, '/api/trainer/students', {
      method: 'POST',
      headers: { 'x-test-trainer': '1' },
      body: JSON.stringify({ name: 'Sam Student', goal: 'Gain strength', unit: 'kg', pin: '2468' }),
    })
    assert.equal(created.status, 201)
    assert.equal(created.data.pin, '2468')
    const studentId = created.data.student.id
    const inviteToken = created.data.inviteToken

    // 2. Public invite metadata
    const meta = await reqJson(base, `/api/invite/${inviteToken}`)
    assert.equal(meta.status, 200)
    assert.equal(meta.data.studentName, 'Sam Student')

    // 3. Reject wrong PIN, accept right PIN
    const bad = await reqJson(base, `/api/invite/${inviteToken}/verify`, {
      method: 'POST',
      body: JSON.stringify({ pin: '0000' }),
    })
    assert.equal(bad.status, 401)
    const ok = await reqJson(base, `/api/invite/${inviteToken}/verify`, {
      method: 'POST',
      body: JSON.stringify({ pin: '2468' }),
    })
    assert.equal(ok.status, 200)
    const studentToken = ok.data.token
    assert.ok(studentToken)

    // 4. Student PUT /api/data blocks non-writable keys (routines, schedule)
    const put = await reqJson(base, '/api/data', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ state: { workouts: [{ id: 'w1', d: '2026-12-25', name: 'Push A', ex: [] }], routines: [{ id: 'hack' }] } }),
    })
    assert.equal(put.status, 200)
    assert.ok(put.data.ignoredKeys.includes('routines'))
    assert.ok(!STUDENT_WRITABLE_KEYS.includes('routines'))

    // 5. Weekly check-in syncs weight & waist
    const ci = await reqJson(base, '/api/student/checkin', {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ sleep: 4, soreness: 2, energy: 5, weight: 78.5, waist: 82, note: 'Felt strong!' }),
    })
    assert.equal(ci.status, 200)

    // 6. Trainer delta polling (?sinceRev=)
    const d1 = await reqJson(base, `/api/trainer/students/${studentId}/data`, {
      headers: { 'x-test-trainer': '1' },
    })
    assert.equal(d1.status, 200)
    assert.equal(d1.data.state.bodyweight[0].w, 78.5)
    assert.equal(d1.data.state.measurements[0].waist, 82)
    const d2 = await reqJson(base, `/api/trainer/students/${studentId}/data?sinceRev=${d1.data.rev}`, {
      headers: { 'x-test-trainer': '1' },
    })
    assert.equal(d2.data.unchanged, true)

    // 7. Trainer saves master template -> bumps student rev
    const tpl = await reqJson(base, '/api/trainer/templates', {
      method: 'PUT',
      headers: { 'x-test-trainer': '1' },
      body: JSON.stringify({ routines: [{ id: 'tpl_1', name: 'Push A', ex: [{ id: 'Barbell_Bench_Press_-_Medium_Grip', sets: 4, reps: '6-8' }] }] }),
    })
    assert.equal(tpl.status, 200)
    const d3 = await reqJson(base, `/api/trainer/students/${studentId}/data?sinceRev=${d1.data.rev}`, {
      headers: { 'x-test-trainer': '1' },
    })
    assert.ok(!d3.data.unchanged)
    assert.ok(d3.data.rev > d1.data.rev)

    // 8. Revoking link invalidates active student session immediately
    const rev = await reqJson(base, `/api/trainer/students/${studentId}/invite/revoke`, {
      method: 'POST',
      headers: { 'x-test-trainer': '1' },
      body: '{}',
    })
    assert.equal(rev.status, 200)
    const afterRev = await reqJson(base, '/api/student/schedule', {
      headers: { Authorization: `Bearer ${studentToken}` },
    })
    assert.equal(afterRev.status, 401)
  } finally {
    server.close()
    coaching.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
