// frontend/src/store/useCoaching.js
// Role-aware coaching state store managing trainer roster, active client context,
// templates, schedules, delta polling (?sinceRev=), and student portal schedule.
import { create } from 'zustand'
import { coachingApi } from '../lib/coaching-api.js'
import { todayISO } from '../lib/format.js'
import { isoAddDays } from '../lib/schedule.js'

const STUDENT_TOKEN_KEY = 'ag_student_token'

export function extractInviteTokenFromUrl() {
  try {
    const sp = new URLSearchParams(window.location.search)
    let tok = sp.get('invite')
    let changedSearch = false
    if (tok && tok.length >= 8) {
      sp.delete('invite')
      changedSearch = true
    }
    let nextHash = window.location.hash || ''
    if (!tok && nextHash.includes('?')) {
      const qIdx = nextHash.indexOf('?')
      const hashPath = nextHash.slice(0, qIdx)
      const hsp = new URLSearchParams(nextHash.slice(qIdx + 1))
      const hTok = hsp.get('invite')
      if (hTok && hTok.length >= 8) {
        tok = hTok
        hsp.delete('invite')
        const hs = hsp.toString()
        nextHash = hashPath + (hs ? '?' + hs : '')
        changedSearch = true
      }
    }
    if (tok && tok.length >= 8 && changedSearch) {
      const nextSearch = sp.toString()
      const nextUrl = window.location.pathname + (nextSearch ? '?' + nextSearch : '') + nextHash
      window.history.replaceState({}, '', nextUrl)
      return tok
    }
  } catch {}
  return null
}

export function savedStudentToken() {
  try { return localStorage.getItem(STUDENT_TOKEN_KEY) || '' } catch { return '' }
}

export function storeStudentToken(tok) {
  try {
    if (tok) localStorage.setItem(STUDENT_TOKEN_KEY, tok)
    else localStorage.removeItem(STUDENT_TOKEN_KEY)
  } catch {}
}

let pollTimer = null
let pollBound = false

export const useCoaching = create((set, get) => ({
  role: null, // 'admin' | 'trainer' | 'student' | null
  inviteToken: null,
  trainerProfile: null,
  studentProfile: null,

  // Trainer state
  roster: [],
  kpis: null,
  recentActivity: [],
  overviewLoading: false,
  templates: { routines: [], customEx: [], updatedAt: null },

  // Active inspected client context
  activeStudentId: null,
  activeStudent: null,
  activeStudentState: null,
  activeStudentRev: null,
  activeStudentPhotos: [],
  activeStudentSchedule: null,
  activeStudentLoading: false,

  // Student portal schedule
  studentSchedule: null,
  studentScheduleDays: {},
  studentScheduleLoading: false,

  setInviteToken: (tok) => set({ inviteToken: tok || null }),

  applyMePayload: (me) => {
    if (!me) {
      set({ role: null, trainerProfile: null, studentProfile: null })
      return
    }
    const role = me.role || (me.user?.role) || (me.user?.admin ? 'admin' : 'trainer')
    set({
      role,
      trainerProfile: me.trainerProfile || get().trainerProfile,
      studentProfile: me.studentProfile || null,
    })
  },

  clearCoaching: () => {
    get().stopPolling()
    storeStudentToken('')
    set({
      role: null,
      trainerProfile: null,
      studentProfile: null,
      roster: [],
      kpis: null,
      recentActivity: [],
      templates: { routines: [], customEx: [], updatedAt: null },
      activeStudentId: null,
      activeStudent: null,
      activeStudentState: null,
      activeStudentRev: null,
      activeStudentPhotos: [],
      activeStudentSchedule: null,
      studentSchedule: null,
      studentScheduleDays: {},
    })
  },

  loadOverview: async () => {
    set({ overviewLoading: true })
    try {
      const data = await coachingApi.overview()
      set({
        roster: Array.isArray(data.students) ? data.students : [],
        kpis: data.kpis || null,
        recentActivity: Array.isArray(data.recentActivity) ? data.recentActivity : [],
        trainerProfile: data.profile || get().trainerProfile,
      })
      return data
    } catch {
      return null
    } finally {
      set({ overviewLoading: false })
    }
  },

  loadTemplates: async () => {
    try {
      const data = await coachingApi.getTemplates()
      set({ templates: { routines: data.routines || [], customEx: data.customEx || [], updatedAt: data.updatedAt || null } })
      return data
    } catch {
      return null
    }
  },

  saveTemplates: async (nextTemplates) => {
    const res = await coachingApi.saveTemplates(nextTemplates)
    set({ templates: { routines: res.routines || [], customEx: res.customEx || [], updatedAt: res.updatedAt || Date.now() } })
    return res
  },

  selectStudent: async (studentId, { from, to } = {}) => {
    if (!studentId) {
      set({
        activeStudentId: null,
        activeStudent: null,
        activeStudentState: null,
        activeStudentRev: null,
        activeStudentPhotos: [],
        activeStudentSchedule: null,
      })
      return null
    }
    const prevId = get().activeStudentId
    if (prevId !== studentId) {
      // Strictly clear previous student state before loading next to prevent cross-client leaks
      set({
        activeStudentId: studentId,
        activeStudent: get().roster.find(s => s.id === studentId) || null,
        activeStudentState: null,
        activeStudentRev: null,
        activeStudentPhotos: [],
        activeStudentSchedule: null,
        activeStudentLoading: true,
      })
    }
    try {
      const today = todayISO()
      const f = from || isoAddDays(today, -14)
      const t = to || isoAddDays(today, 35)
      const [dataRes, schedRes] = await Promise.all([
        coachingApi.getStudentData(studentId),
        coachingApi.getStudentSchedule(studentId, f, t),
      ])
      if (get().activeStudentId !== studentId) return null
      set({
        activeStudent: dataRes.student || get().activeStudent,
        activeStudentState: dataRes.state || null,
        activeStudentRev: dataRes.rev ?? null,
        activeStudentPhotos: Array.isArray(dataRes.recentPhotos) ? dataRes.recentPhotos : [],
        activeStudentSchedule: schedRes || null,
        activeStudentLoading: false,
      })
      return dataRes
    } catch {
      if (get().activeStudentId === studentId) set({ activeStudentLoading: false })
      return null
    }
  },

  pollActiveStudent: async () => {
    const { activeStudentId, activeStudentRev, role } = get()
    if (!activeStudentId || (role !== 'trainer' && role !== 'admin')) return
    try {
      const res = await coachingApi.getStudentData(activeStudentId, activeStudentRev ?? undefined)
      if (get().activeStudentId !== activeStudentId) return
      if (res?.unchanged) return
      set({
        activeStudent: res.student || get().activeStudent,
        activeStudentState: res.state || get().activeStudentState,
        activeStudentRev: res.rev ?? activeStudentRev,
        activeStudentPhotos: Array.isArray(res.recentPhotos) ? res.recentPhotos : get().activeStudentPhotos,
      })
    } catch {}
  },

  refreshStudentSchedule: async (studentId, from, to) => {
    const id = studentId || get().activeStudentId
    if (!id) return null
    const today = todayISO()
    const sched = await coachingApi.getStudentSchedule(id, from || isoAddDays(today, -14), to || isoAddDays(today, 35))
    if (get().activeStudentId === id) set({ activeStudentSchedule: sched })
    return sched
  },

  loadMySchedule: async (from, to) => {
    set({ studentScheduleLoading: true })
    try {
      const today = todayISO()
      const sched = await coachingApi.getMySchedule(from || isoAddDays(today, -14), to || isoAddDays(today, 45))
      set({
        studentSchedule: sched,
        studentScheduleDays: sched?.days || {},
      })
      return sched
    } catch {
      return null
    } finally {
      set({ studentScheduleLoading: false })
    }
  },

  startPolling: () => {
    if (pollTimer) return
    const tick = () => {
      if (document.visibilityState === 'hidden') return
      const { role, activeStudentId } = get()
      if (role === 'trainer' || role === 'admin') {
        if (activeStudentId) get().pollActiveStudent()
      } else if (role === 'student') {
        get().loadMySchedule()
      }
    }
    pollTimer = setInterval(tick, 12000)
    if (!pollBound) {
      pollBound = true
      window.addEventListener('focus', tick)
      window.addEventListener('online', tick)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') tick()
      })
    }
  },

  stopPolling: () => {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  },
}))
