// frontend/src/lib/progress-report.js
// Builds shareable text summaries and print/PDF-ready HTML progress reports for students.
import { analyzeLiftProgress } from './lift-progress.js'

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildProgressReportData({ student, state, trainerProfile }) {
  const unit = student?.unit || state?.unit || 'kg'
  const workouts = Array.isArray(state?.workouts) ? state.workouts : []
  const bw = [...(Array.isArray(state?.bodyweight) ? state.bodyweight : [])].sort((a, b) => String(a?.d || '').localeCompare(String(b?.d || '')))
  const startW = bw.length ? bw[0].w : null
  const currentW = bw.length ? bw[bw.length - 1].w : null
  const weightDelta = startW != null && currentW != null ? Math.round((currentW - startW) * 10) / 10 : null

  const meas = [...(Array.isArray(state?.measurements) ? state.measurements : [])]
    .filter(m => m?.waist != null)
    .sort((a, b) => String(a?.d || '').localeCompare(String(b?.d || '')))
  const startWaist = meas.length ? meas[0].waist : null
  const currentWaist = meas.length ? meas[meas.length - 1].waist : null
  const waistDelta = startWaist != null && currentWaist != null ? Math.round((currentWaist - startWaist) * 10) / 10 : null

  const liftProgress = analyzeLiftProgress(state, unit)
  const photosCount = (Array.isArray(state?.progressPhotos) ? state.progressPhotos.length : 0)
    + workouts.reduce((s, w) => s + (Array.isArray(w?.media) ? w.media.length : 0), 0)

  return {
    generatedAt: new Date().toLocaleDateString(),
    trainerName: trainerProfile?.studioName || trainerProfile?.name || 'ArachGym Coaching',
    studentName: student?.name || 'Student',
    goal: student?.goal || 'Strength & Conditioning',
    unit,
    adherence: student?.adherence ?? 0,
    totalWorkouts: workouts.length,
    workoutsThisWeek: student?.workoutsThisWeek ?? 0,
    currentWeight: currentW,
    weightDelta,
    currentWaist,
    waistDelta,
    photosCount,
    readyToBump: liftProgress.readyToBump.slice(0, 5),
    stalled: liftProgress.stalled.slice(0, 5),
    progressing: liftProgress.progressing.slice(0, 5),
  }
}

export function formatShareSummaryText(report) {
  const lines = [
    `📊 ${report.studentName} — Progress Report (${report.generatedAt})`,
    `Coach: ${report.trainerName}`,
    `Goal: ${report.goal}`,
    '',
    `• Adherence: ${report.adherence}%`,
    `• Total Workouts: ${report.totalWorkouts} (${report.workoutsThisWeek} this week)`,
  ]
  if (report.currentWeight != null) {
    const sign = report.weightDelta > 0 ? '+' : ''
    lines.push(`• Body Weight: ${report.currentWeight} ${report.unit}${report.weightDelta != null ? ` (${sign}${report.weightDelta} ${report.unit})` : ''}`)
  }
  if (report.currentWaist != null) {
    const sign = report.waistDelta > 0 ? '+' : ''
    lines.push(`• Waist: ${report.currentWaist} cm${report.waistDelta != null ? ` (${sign}${report.waistDelta} cm)` : ''}`)
  }
  if (report.readyToBump.length) {
    lines.push('', '🚀 Ready to Increase Load:')
    for (const l of report.readyToBump) {
      lines.push(`  - ${l.name}: ${l.lastWeight} ${l.unit} × ${l.lastReps} → try ${l.suggestedWeight} ${l.unit}`)
    }
  }
  if (report.stalled.length) {
    lines.push('', '⚠️ Focus / Plateau Watch:')
    for (const l of report.stalled) {
      lines.push(`  - ${l.name}: ${l.lastWeight} ${l.unit} × ${l.lastReps}`)
    }
  }
  lines.push('', `Progress photos logged: ${report.photosCount}`)
  return lines.join('\n')
}

export function buildProgressReportHTML(report) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(report.studentName)} — Progress Report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #14161c; max-width: 780px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #00a3b8; padding-bottom: 12px; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 24px; }
  .meta { color: #555; font-size: 13px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #e2e5ea; border-radius: 10px; padding: 12px; }
  .kpi-val { font-size: 22px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .kpi-lbl { font-size: 12px; color: #666; }
  h2 { font-size: 16px; margin: 20px 0 8px; }
  ul { padding-left: 18px; margin: 0; }
  li { margin: 4px 0; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${esc(report.studentName)}</h1>
      <div class="meta">Goal: ${esc(report.goal)}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div><strong>${esc(report.trainerName)}</strong></div>
      <div>${esc(report.generatedAt)}</div>
    </div>
  </header>
  <section class="kpis">
    <div class="kpi"><div class="kpi-val">${esc(report.adherence)}%</div><div class="kpi-lbl">Adherence</div></div>
    <div class="kpi"><div class="kpi-val">${esc(report.totalWorkouts)}</div><div class="kpi-lbl">Total Workouts</div></div>
    <div class="kpi"><div class="kpi-val">${report.currentWeight != null ? `${esc(report.currentWeight)} ${esc(report.unit)}` : '—'}</div><div class="kpi-lbl">Weight ${report.weightDelta != null ? `(${report.weightDelta > 0 ? '+' : ''}${esc(report.weightDelta)})` : ''}</div></div>
    <div class="kpi"><div class="kpi-val">${report.currentWaist != null ? `${esc(report.currentWaist)} cm` : '—'}</div><div class="kpi-lbl">Waist ${report.waistDelta != null ? `(${report.waistDelta > 0 ? '+' : ''}${esc(report.waistDelta)})` : ''}</div></div>
  </section>
  ${report.readyToBump.length ? `<h2>Ready to Increase Load</h2><ul>${report.readyToBump.map(l => `<li><strong>${esc(l.name)}</strong>: ${esc(l.lastWeight)} ${esc(l.unit)} × ${esc(l.lastReps)} → try ${esc(l.suggestedWeight)} ${esc(l.unit)}</li>`).join('')}</ul>` : ''}
  ${report.stalled.length ? `<h2>Plateau Watch</h2><ul>${report.stalled.map(l => `<li><strong>${esc(l.name)}</strong>: ${esc(l.lastWeight)} ${esc(l.unit)} × ${esc(l.lastReps)}</li>`).join('')}</ul>` : ''}
  ${report.progressing.length ? `<h2>Strongest Momentum</h2><ul>${report.progressing.map(l => `<li><strong>${esc(l.name)}</strong>: +${esc(l.deltaPct)}% est. 1RM</li>`).join('')}</ul>` : ''}
  <p class="meta" style="margin-top:28px">Progress photos logged: ${esc(report.photosCount)}</p>
</body>
</html>`
}
