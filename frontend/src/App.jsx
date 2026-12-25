import { useEffect, useLayoutEffect, useRef } from 'react'
import { HashRouter, Routes, Route, Navigate, useNavigate, useLocation, useNavigationType } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useStore } from './store/useStore.js'
import { useCoaching, extractInviteTokenFromUrl, savedStudentToken, storeStudentToken } from './store/useCoaching.js'
import { setRemoteAuth } from './lib/api.js'
import { coachingApi } from './lib/coaching-api.js'
import { useUI } from './store/useUI.js'
import { bindUI } from './components/ui.jsx'
import { setWeightDecimals } from './lib/format.js'
import { accentValue, applyAccent } from './lib/accent.js'
import { setLang, useLang, baseLang } from './lib/i18n.js'
import { effectiveLang } from './lib/default-lang.js'
import { setPlayOnSilent, setVibrate, setAlarmBuzzer } from './lib/sound.js'
import { buzzAsAlarm } from './lib/rest-alert.js'
import { setNav } from './lib/nav.js'
import { setSystemBarsLight } from './lib/system-bars.js'
import { initBackButton } from './lib/back.js'
import { useWakeLock } from './lib/wakelock.js'
import { installViewportGuard } from './lib/viewport-guard.js'
import { installChipDrag } from './lib/hchips.js'
import { syncPushSubscription } from './lib/push.js'
import { MOBILE } from './lib/mobile.js'
import { exitWorkoutEdit, startFlow } from './sheets.jsx'
import Icon from './components/Icon.jsx'
import ArachGymLogo from './components/ArachGymLogo.jsx'
import AnimatedRadialBackground from './components/AnimatedRadialBackground.jsx'
import TabBar from './components/TabBar.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import Modals from './components/Modals.jsx'
import Toast from './components/Toast.jsx'
import SyncBanner from './components/SyncBanner.jsx'
import RestTimer from './components/RestTimer.jsx'
import TimerFlash from './components/TimerFlash.jsx'
import { openDeviceLinkRedeem } from './components/Passkeys.jsx'
import Login from './views/Login.jsx'
import InvitePinLogin from './views/InvitePinLogin.jsx'
import TrainerSidebar from './components/TrainerSidebar.jsx'
import TrainerHome from './views/TrainerHome.jsx'
import ClientDetail from './views/ClientDetail.jsx'
import TrainerTemplates from './views/TrainerTemplates.jsx'
import TrainerCalendar from './views/TrainerCalendar.jsx'
import StudentHome from './views/StudentHome.jsx'
import StudentSchedule from './views/StudentSchedule.jsx'
import MobileOnboarding from './views/MobileOnboarding.jsx'
import Home from './views/Home.jsx'
import CheckIn from './views/CheckIn.jsx'
import Plan from './views/Plan.jsx'
import RoutineEdit from './views/RoutineEdit.jsx'
import Workout from './views/Workout.jsx'
import Stats from './views/Stats.jsx'
import History from './views/History.jsx'
import Library from './views/Library.jsx'
import Muscles from './views/Muscles.jsx'
import StructuralBalance from './views/StructuralBalance.jsx'
import ProgressPhotos from './views/ProgressPhotos.jsx'
import { SettingsRoute } from './views/Settings.jsx'
import Admin from './views/Admin.jsx'
import CoachChat from './views/CoachChat.jsx'
import Measurements from './views/Measurements.jsx'
import CoachIntake from './views/CoachIntake.jsx'
import CoachSetup from './views/CoachSetup.jsx'

// last known scrollY per route, so back-navigation can put the page where it was
const scrollPositions = new Map()

bindUI(useUI)   // lets the shared controls open sheets without importing the store at module scope

// theme === 'system' follows the OS/browser preference instead of a fixed choice.
const resolveTheme = theme => theme === 'light' || theme === 'dark'
  ? theme
  : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

function applyPrefs(theme, accent) {
  const de = document.documentElement
  de.dataset.theme = resolveTheme(theme)
  applyAccent(de, accent, de.dataset.theme)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = de.dataset.theme === 'light' ? '#f2f2f7' : '#000000'
  if (MOBILE) setSystemBarsLight(de.dataset.theme === 'light')
}

function Shell() {
  const navigate = useNavigate()
  const loc = useLocation()
  const navType = useNavigationType()
  const { S, user, ready } = useStore()
  // iOS: whether timer sounds get past the ring/silent switch (Settings → Sounds). Page-level,
  // so it is applied here on load and on change rather than at each beep.
  useEffect(() => { setPlayOnSilent(!!S.soundOnSilent) }, [S.soundOnSilent])
  // Settings → Vibrate, the same way: one page-level switch rather than a check at each buzz.
  useEffect(() => { setVibrate(S.vibrate !== false) }, [S.vibrate])
  // Android app: "Vibrate when the phone is on silent" sends the end-of-rest buzz through the
  // native side as an alarm (#375). buzzAsAlarm answers false off Android, so iOS buzzes as before.
  useEffect(() => { setAlarmBuzzer(MOBILE && S.vibrate !== false && S.vibrateOnSilent ? buzzAsAlarm : null) }, [S.vibrate, S.vibrateOnSilent])
  const isGuest = useStore(s => s.isGuest())
  const needsMobileOnboarding = useStore(s => s.needsMobileOnboarding)
  const coachingRole = useCoaching(s => s.role)
  const inviteToken = useCoaching(s => s.inviteToken)
  const setInviteToken = useCoaching(s => s.setInviteToken)
  const applyMePayload = useCoaching(s => s.applyMePayload)
  const startPolling = useCoaching(s => s.startPolling)
  const isTrainer = coachingRole !== 'student'
  const isStudent = coachingRole === 'student'

  // Sync coaching role discovery when signed in
  useEffect(() => {
    if (!user || isGuest) return
    let alive = true
    coachingApi.me()
      .then(me => {
        if (!alive) return
        if (me?.role === 'trainer' || me?.role === 'admin') {
          // Ensure no stale student token overrides trainer requests
          storeStudentToken('')
          setRemoteAuth('', null)
        }
        applyMePayload(me)
        startPolling()
      })
      .catch(() => {})
    return () => { alive = false }
  }, [user?.id, isGuest, applyMePayload, startPolling])
  const langV = useLang()   // re-renders the whole shell when the language (pack) changes
  useEffect(() => { setNav(navigate) }, [navigate])
  const lastEditPath = useRef(loc.pathname)
  // Any in-app route exit, browser back included, returns to the persisted draft and asks for a
  // save decision. Reload needs no prompt because the draft itself is already in local storage.
  useEffect(() => {
    const previous = lastEditPath.current
    lastEditPath.current = loc.pathname
    // The live store, not this render's S: a save that just closed the editor may not have
    // reached this render yet, and asking again would offer to delete the workout it saved.
    if (previous !== '/workout' || !useStore.getState().S.active?.editingWorkoutId || loc.pathname === '/workout') return
    const destination = loc.pathname + loc.search
    navigate('/workout', { replace: true })
    exitWorkoutEdit(() => navigate(destination, { replace: true }))
  }, [loc.pathname, loc.search, S.active?.editingWorkoutId, navigate])
  // A preset key, or the user's own colour as '#rrggbb' (lib/accent.js), already checked.
  const accent = accentValue(S)
  useEffect(() => { applyPrefs(S.theme, accent) }, [S.theme, accent])
  // 'system' needs to react live if the OS theme flips while the app is open, not just on
  // the next mount — a fixed 'dark'/'light' choice never re-fires this since matchMedia
  // isn't consulted for those.
  useEffect(() => {
    if (S.theme !== 'system' || !window.matchMedia) return
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyPrefs(S.theme, accent)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [S.theme, accent])
  // A profile that never picked a language follows the instance default or the browser (#303) —
  // worked out here, on this device, and never written into the synced state (lib/default-lang.js).
  const config = useStore(s => s.config)
  const lang = effectiveLang(S, config)
  useEffect(() => { setLang(lang, S.enParens?.[baseLang(lang)] ?? true, S.enOnly?.[baseLang(lang)] === true) }, [lang, S.enParens, S.enOnly])
  // Same shape as the language: a module-level display setting, pushed when it changes (#139).
  useEffect(() => { setWeightDecimals(S.wdec) }, [S.wdec])
  useEffect(() => { document.documentElement.lang = lang }, [langV, lang])
  // Forward navigation starts at the top; going back lands where you left off.
  // The position is recorded from scroll events rather than read at route
  // change, because by then a shorter page may already have clamped it.
  const pathRef = useRef(null)
  // iOS leaves the page displaced after the keyboard goes away (see lib/viewport-guard.js).
  useEffect(() => installViewportGuard(), [])
  // Click-drag a horizontal chip strip to scroll it sideways (lib/hchips.js) — on a desktop
  // browser there's otherwise no way to reach the filters past the edge.
  useEffect(() => installChipDrag(), [])
  // Once per signed-in boot, hand the server this browser's push subscription again (see
  // lib/push.js): a subscription the instance lost is back before the next reminder is due,
  // with nobody having to visit Settings. Web only — the APK has no service worker.
  useEffect(() => {
    if (MOBILE || !user || !ready) return
    syncPushSubscription().catch(() => {})
  }, [user?.id, ready])
  // Opened from a device-link QR code (#95): once boot knows who is here, the sheet that redeems
  // it opens by itself — over the sign-in screen, or over the app for a guest or a signed-in
  // browser. Once per visit; closed, the code stays for the sign-in screen's own button.
  const linkCode = useStore(s => s.linkCode)
  const linkOffered = useRef(false)
  useEffect(() => {
    if (!ready || !linkCode || linkOffered.current) return
    linkOffered.current = true
    openDeviceLinkRedeem()
  }, [ready, linkCode])
  useEffect(() => {
    const onScroll = () => {
      // Modals pins the body while a sheet is open; scrollY is 0 then, not a position.
      if (document.body.style.position === 'fixed') return
      scrollPositions.set(pathRef.current, window.scrollY)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  useLayoutEffect(() => {
    const first = pathRef.current === null
    const samePath = pathRef.current === loc.pathname
    pathRef.current = loc.pathname
    // A fresh load arrives as a POP with nothing remembered. It goes to the top like any new
    // route — now, not a frame later: that frame landed on top of a scroll a view made on mount
    // (the superset card centring its row, views/Workout.jsx), and a smooth scroll cut off by a
    // scrollTo is simply gone.
    if (navType !== 'POP' || first) { window.scrollTo(0, 0); return }
    // A POP that stays on the route we are on is not a back-navigation: it is the history
    // entry a sheet pushed (Modals.jsx, #63) being unwound as the sheet closes. Nothing new
    // mounted, Modals puts the page back where it was itself, and a view that scrolled on
    // purpose because the sheet closed — the workout list going to the current exercise after
    // ⋯ → Layout → List (#224) — must not be dragged back to a position recorded before that
    // scroll's event had even been dispatched.
    if (samePath) return
    const y = scrollPositions.get(loc.pathname) || 0
    // the restored view needs a layout pass before it is tall enough to scroll to y
    const frame = window.requestAnimationFrame(() => window.scrollTo(0, y))
    return () => window.cancelAnimationFrame(frame)
  }, [loc.pathname, navType])
  // bound to the workout, not to the route — checking Stats mid-session keeps the screen on
  useWakeLock(!!S.active && !S.active.editingWorkoutId && S.keepAwake !== false)
  // A running workout has the whole screen (v1.3.11): no tab bar, and the rest bar docks to the
  // bottom edge in its place. Its header's ⌄ goes back to the app, where the tab bar's Resume
  // brings it back.
  const inWorkout = loc.pathname === '/workout' && !!S.active
  useEffect(() => {
    document.body.classList.toggle('no-tabbar', inWorkout)
    return () => document.body.classList.remove('no-tabbar')
  }, [inWorkout])
  const authed = user || isGuest
  // The chat owns the bottom of the screen as well: its composer sits where the tabs would be.
  // The first-launch card has no tabs either: they changed the route behind it.
  const noTabs = inWorkout || loc.pathname === '/coach' || needsMobileOnboarding || !!inviteToken
  useEffect(() => {
    document.body.classList.toggle('trainer-studio-shell', authed && isTrainer && !inviteToken)
    return () => document.body.classList.remove('trainer-studio-shell')
  }, [authed, isTrainer, inviteToken])
  if (!ready && !authed) return (
    <motion.div
      id="app"
      className="splash-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <AnimatedRadialBackground />
      <div className="splash-content">
        <ArachGymLogo size={112} variant="splash" />
        <div className="glass-loading-indicator" aria-label="Loading">
          <span className="glass-loading-dot" />
          <span className="glass-loading-dot" />
          <span className="glass-loading-dot" />
        </div>
      </div>
    </motion.div>
  )

  return (
    <>
      {/* Animated slow-moving radial gradient background in the root layout */}
      <AnimatedRadialBackground />

      {/* keyed on the route with AnimatePresence for silky page transitions */}
      {authed && isTrainer && !inviteToken && <TrainerSidebar />}
      <AnimatePresence mode="wait">
        <motion.div
          id="app"
          key={loc.pathname}
          initial={{ opacity: 0, y: 7, filter: 'blur(3px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -5, filter: 'blur(2px)' }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className={'vfade' + (authed && isTrainer && !inviteToken ? ' trainer-main-viewport' : '')}
        >
          <ErrorBoundary>
            {inviteToken ? (
              <InvitePinLogin token={inviteToken} onCancel={() => setInviteToken(null)} />
            ) : !authed ? <Login /> : needsMobileOnboarding ? <MobileOnboarding /> : (
              <Routes location={loc}>
                {/* Role-aware home */}
                <Route path="/home" element={isStudent ? <StudentHome /> : isTrainer ? <TrainerHome /> : <Home />} />
                {/* Trainer Studio routes */}
                <Route path="/clients" element={isTrainer ? <TrainerHome /> : <Navigate to="/home" replace />} />
                <Route path="/clients/:id" element={isTrainer ? <ClientDetail /> : <Navigate to="/home" replace />} />
                <Route path="/calendar" element={isTrainer ? <TrainerCalendar /> : <Navigate to="/schedule" replace />} />
                <Route path="/templates" element={isTrainer ? <TrainerTemplates /> : <Navigate to="/home" replace />} />
                {/* Student Portal routes */}
                <Route path="/schedule" element={isStudent ? <StudentSchedule /> : <Navigate to="/calendar" replace />} />
                {/* Gym check-in — switched off in Settings, the route falls through to the
                    catch-all redirect below. */}
                {S.checkIn !== false && <Route path="/checkin" element={<CheckIn />} />}
                <Route path="/plan" element={<Plan />} />
                <Route path="/plan/r/:id" element={<RoutineEdit />} />
                <Route path="/workout" element={<Workout />} />
                <Route path="/stats" element={<Stats />} />
                <Route path="/history" element={<History />} />
                <Route path="/library" element={<Library />} />
                <Route path="/muscles" element={<Muscles />} />
                <Route path="/structural-balance" element={<StructuralBalance />} />
                <Route path="/progress-photos" element={<ProgressPhotos />} />
                <Route path="/measurements" element={<Measurements />} />
                <Route path="/settings" element={<SettingsRoute />} />
                <Route path="/settings/:page" element={<SettingsRoute />} />
                {/* The Coach screens gate themselves on the instance config; the routes exist
                    unconditionally so a deep link from a notification lands somewhere sane
                    rather than on the catch-all. */}
                <Route path="/coach" element={<CoachChat />} />
                <Route path="/coach/intake" element={<CoachIntake />} />
                <Route path="/coach/proposal" element={<Navigate to="/coach" replace />} />
                <Route path="/coach/setup" element={<CoachSetup />} />
                <Route path="/admin" element={user?.admin ? <Admin /> : <Navigate to="/home" replace />} />
                <Route path="*" element={<Navigate to="/home" replace />} />
              </Routes>
            )}
          </ErrorBoundary>
        </motion.div>
      </AnimatePresence>
      {/* Outside #app: the view's fade-in animates a transform, and a fixed element inside it
          would ride along with the page for the length of it. Decides for itself when to show —
          including on the sign-in screen, when the server has just ended the session. */}
      <SyncBanner />
      {!noTabs && <TabBar onStart={startFlow} />}
      <RestTimer />
      <Modals />
      <Toast />
      <TimerFlash />
    </>
  )
}

export default function App() {
  const boot = useStore(s => s.boot)
  useEffect(() => {
    const inv = extractInviteTokenFromUrl()
    if (inv) useCoaching.getState().setInviteToken(inv)
    const stTok = savedStudentToken()
    if (stTok) setRemoteAuth('', stTok)
    boot()
  }, [boot])
  // Android system back — sheet, then page, then press-again-to-exit (see lib/back.js)
  useEffect(() => {
    let stop = null, gone = false
    initBackButton().then(fn => { if (gone) fn(); else stop = fn })
    return () => { gone = true; stop?.() }
  }, [])
  return <HashRouter><Shell /></HashRouter>
}
