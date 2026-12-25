// frontend/src/lib/coaching-api.js
// Client helpers for the ArachGym Trainer-to-Student Coaching API.
import { api } from './api.js'

const q = params => {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params || {})) {
    if (v != null && v !== '') sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? '?' + s : ''
}

export const coachingApi = {
  // Auth / Role discovery
  me: () => api('/api/me'),
  config: () => api('/api/config'),
  updateTrainerProfile: data => api('/api/trainer/profile', { method: 'PATCH', body: JSON.stringify(data) }),

  // Trainer overview & roster
  overview: () => api('/api/trainer/overview'),
  listStudents: () => api('/api/trainer/students'),
  createStudent: data => api('/api/trainer/students', { method: 'POST', body: JSON.stringify(data) }),
  getStudent: id => api(`/api/trainer/students/${encodeURIComponent(id)}`),
  updateStudent: (id, data) => api(`/api/trainer/students/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteStudent: id => api(`/api/trainer/students/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  rotateInvite: (id, opts = {}) => api(`/api/trainer/students/${encodeURIComponent(id)}/invite/rotate`, { method: 'POST', body: JSON.stringify(opts) }),
  revokeInvite: id => api(`/api/trainer/students/${encodeURIComponent(id)}/invite/revoke`, { method: 'POST', body: JSON.stringify({}) }),

  // Public invite & PIN sign-in
  inviteMeta: token => api(`/api/invite/${encodeURIComponent(token)}`),
  verifyPin: (token, pin) => api(`/api/invite/${encodeURIComponent(token)}/verify`, { method: 'POST', body: JSON.stringify({ pin }) }),

  // Templates
  getTemplates: () => api('/api/trainer/templates'),
  saveTemplates: data => api('/api/trainer/templates', { method: 'PUT', body: JSON.stringify(data) }),

  // Schedules
  getStudentSchedule: (studentId, from, to) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/schedule${q({ from, to })}`),
  saveStudentSchedule: (studentId, data) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/schedule`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteScheduleEntry: (studentId, entryId) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/schedule/${encodeURIComponent(entryId)}`, { method: 'DELETE' }),
  copySchedule: (studentId, fromStudentId) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/schedule/copy`, { method: 'POST', body: JSON.stringify({ fromStudentId }) }),
  getMySchedule: (from, to) => api(`/api/student/schedule${q({ from, to })}`),

  // Student data sync, notes, check-ins
  getStudentData: (studentId, sinceRev) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/data${q(sinceRev != null ? { sinceRev } : {})}`),
  saveStudentData: (studentId, state) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/data`, { method: 'PUT', body: JSON.stringify({ state }) }),
  sendWorkoutFeedback: (studentId, workoutId, text) => api(`/api/trainer/students/${encodeURIComponent(studentId)}/workouts/${encodeURIComponent(workoutId)}/feedback`, { method: 'POST', body: JSON.stringify({ text }) }),
  markNotesSeen: studentId => api(`/api/trainer/students/${encodeURIComponent(studentId)}/notes/seen`, { method: 'POST', body: JSON.stringify({}) }),
  markCheckInsSeen: studentId => api(`/api/trainer/students/${encodeURIComponent(studentId)}/checkins/seen`, { method: 'POST', body: JSON.stringify({}) }),

  // Student portal actions
  studentLogout: () => api('/api/student/logout', { method: 'POST', body: JSON.stringify({}) }),
  submitStudentFeedback: data => api('/api/student/feedback', { method: 'POST', body: JSON.stringify(data) }),
  submitCheckIn: data => api('/api/student/checkin', { method: 'POST', body: JSON.stringify(data) }),
}
