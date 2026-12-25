// frontend/src/lib/starter-programs.js
// Evidence-based starter programs trainers can import directly into their Master Template Library.
import { EXIDX } from './exercises.js'
import { topNoteOf } from './top-exercises.js'

function ex(id, sets = 3, reps = '8-12', rest = 90) {
  const found = EXIDX[id]
  return {
    id,
    name: found?.n || id.replace(/_/g, ' '),
    sets,
    reps,
    rest,
    note: topNoteOf(id),
  }
}

export const STARTER_PROGRAMS = [
  {
    id: 'ppl-6',
    name: 'Push / Pull / Legs (6-Day)',
    description: 'High-frequency hypertrophy split with 6 balanced sessions per week.',
    daysPerWeek: 6,
    weeklySplit: [
      { weekday: 1, key: 'push-a' },
      { weekday: 2, key: 'pull-a' },
      { weekday: 3, key: 'legs-a' },
      { weekday: 4, key: 'push-b' },
      { weekday: 5, key: 'pull-b' },
      { weekday: 6, key: 'legs-b' },
    ],
    routines: [
      {
        key: 'push-a',
        name: 'Push A (Chest Focus)',
        ex: [
          ex('Barbell_Bench_Press_-_Medium_Grip', 4, '6-8', 150),
          ex('Barbell_Incline_Bench_Press_-_Medium_Grip', 3, '8-10', 120),
          ex('Cable_Seated_Lateral_Raise', 3, '12-15', 60),
          ex('Cable_Crossover', 3, '12-15', 60),
          ex('Cable_Rope_Overhead_Triceps_Extension', 3, '10-12', 75),
        ],
      },
      {
        key: 'pull-a',
        name: 'Pull A (Back Width)',
        ex: [
          ex('Barbell_Deadlift', 3, '5-6', 180),
          ex('Close-Grip_Front_Lat_Pulldown', 3, '8-12', 90),
          ex('Bent_Over_Two-Dumbbell_Row', 3, '10-12', 90),
          ex('Face_Pull', 3, '15-20', 60),
          ex('Barbell_Curl', 3, '8-12', 75),
        ],
      },
      {
        key: 'legs-a',
        name: 'Legs A (Quad Focus)',
        ex: [
          ex('Barbell_Full_Squat', 4, '6-8', 180),
          ex('Romanian_Deadlift', 3, '8-10', 120),
          ex('Leg_Extensions', 3, '12-15', 75),
          ex('Barbell_Seated_Calf_Raise', 4, '12-15', 60),
          ex('Hanging_Leg_Raise', 3, '10-15', 60),
        ],
      },
      {
        key: 'push-b',
        name: 'Push B (Shoulder Focus)',
        ex: [
          ex('Dumbbell_Shoulder_Press', 4, '8-10', 120),
          ex('Decline_Dumbbell_Bench_Press', 3, '8-12', 90),
          ex('Cable_Chest_Press', 3, '10-12', 90),
          ex('Alternating_Deltoid_Raise', 3, '12-15', 60),
          ex('Cable_Lying_Triceps_Extension', 3, '10-12', 75),
        ],
      },
      {
        key: 'pull-b',
        name: 'Pull B (Back Thickness)',
        ex: [
          ex('Bent_Over_Barbell_Row', 4, '6-10', 120),
          ex('Chin-Up', 3, '6-10', 120),
          ex('Cable_Rear_Delt_Fly', 3, '15-20', 60),
          ex('Barbell_Shrug', 3, '10-12', 75),
          ex('Alternate_Hammer_Curl', 3, '10-12', 75),
        ],
      },
      {
        key: 'legs-b',
        name: 'Legs B (Glute / Ham Focus)',
        ex: [
          ex('Barbell_Hip_Thrust', 4, '8-10', 120),
          ex('Barbell_Walking_Lunge', 3, '10/leg', 90),
          ex('Ball_Leg_Curl', 3, '12-15', 75),
          ex('Calf_Press_On_The_Leg_Press_Machine', 4, '12-15', 60),
          ex('Cable_Crunch', 3, '12-15', 60),
        ],
      },
    ],
  },
  {
    id: 'upper-lower-4',
    name: 'Upper / Lower (4-Day)',
    description: 'Balanced strength and muscle split ideal for busy 4-day schedules.',
    daysPerWeek: 4,
    weeklySplit: [
      { weekday: 1, key: 'upper-a' },
      { weekday: 2, key: 'lower-a' },
      { weekday: 4, key: 'upper-b' },
      { weekday: 5, key: 'lower-b' },
    ],
    routines: [
      {
        key: 'upper-a',
        name: 'Upper A (Strength)',
        ex: [
          ex('Barbell_Bench_Press_-_Medium_Grip', 4, '6-8', 150),
          ex('Bent_Over_Barbell_Row', 4, '6-8', 120),
          ex('Dumbbell_Shoulder_Press', 3, '8-10', 90),
          ex('Close-Grip_Front_Lat_Pulldown', 3, '10-12', 90),
          ex('Barbell_Curl', 3, '10-12', 60),
        ],
      },
      {
        key: 'lower-a',
        name: 'Lower A (Squat)',
        ex: [
          ex('Barbell_Full_Squat', 4, '6-8', 180),
          ex('Romanian_Deadlift', 3, '8-10', 120),
          ex('Leg_Extensions', 3, '12-15', 75),
          ex('Barbell_Seated_Calf_Raise', 4, '12-15', 60),
          ex('Plank', 3, '45-60s', 60),
        ],
      },
      {
        key: 'upper-b',
        name: 'Upper B (Hypertrophy)',
        ex: [
          ex('Barbell_Incline_Bench_Press_-_Medium_Grip', 3, '8-10', 120),
          ex('Chin-Up', 3, '8-10', 90),
          ex('Cable_Seated_Lateral_Raise', 4, '12-15', 60),
          ex('Face_Pull', 3, '15-20', 60),
          ex('Cable_Rope_Overhead_Triceps_Extension', 3, '10-12', 75),
        ],
      },
      {
        key: 'lower-b',
        name: 'Lower B (Hinge)',
        ex: [
          ex('Barbell_Deadlift', 3, '5-6', 180),
          ex('Barbell_Hip_Thrust', 3, '8-12', 120),
          ex('Barbell_Walking_Lunge', 3, '10/leg', 90),
          ex('Ball_Leg_Curl', 3, '12-15', 75),
          ex('Hanging_Leg_Raise', 3, '10-15', 60),
        ],
      },
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full Body (3-Day)',
    description: 'Efficient 3-day total-body program for beginners and busy professionals.',
    daysPerWeek: 3,
    weeklySplit: [
      { weekday: 1, key: 'fb-a' },
      { weekday: 3, key: 'fb-b' },
      { weekday: 5, key: 'fb-c' },
    ],
    routines: [
      {
        key: 'fb-a',
        name: 'Full Body A',
        ex: [
          ex('Barbell_Squat', 3, '6-8', 150),
          ex('Barbell_Bench_Press_-_Medium_Grip', 3, '6-8', 120),
          ex('Bent_Over_Two-Dumbbell_Row', 3, '8-12', 90),
          ex('Cable_Seated_Lateral_Raise', 3, '12-15', 60),
          ex('Plank', 3, '45s', 60),
        ],
      },
      {
        key: 'fb-b',
        name: 'Full Body B',
        ex: [
          ex('Romanian_Deadlift', 3, '8-10', 120),
          ex('Dumbbell_Shoulder_Press', 3, '8-10', 90),
          ex('Close-Grip_Front_Lat_Pulldown', 3, '10-12', 90),
          ex('Leg_Extensions', 3, '12-15', 75),
          ex('Alternate_Hammer_Curl', 3, '10-12', 60),
        ],
      },
      {
        key: 'fb-c',
        name: 'Full Body C',
        ex: [
          ex('Barbell_Hip_Thrust', 3, '8-10', 120),
          ex('Barbell_Incline_Bench_Press_-_Medium_Grip', 3, '8-10', 120),
          ex('Chin-Up', 3, '6-10', 90),
          ex('Face_Pull', 3, '15-20', 60),
          ex('Cable_Crunch', 3, '12-15', 60),
        ],
      },
    ],
  },
]

export function mergeStarterProgram(existingRoutines, program) {
  const existing = Array.isArray(existingRoutines) ? [...existingRoutines] : []
  const now = Date.now()
  const added = []
  for (const r of (program?.routines || [])) {
    const id = `tpl_${program.id}_${r.key}_${Math.random().toString(36).slice(2, 6)}`
    const routine = {
      id,
      name: r.name,
      ex: r.ex.map(e => ({ ...e })),
      sourceProgram: program.id,
      updatedAt: now,
    }
    added.push(routine)
    existing.push(routine)
  }
  return { routines: existing, added }
}

export function resolvePrescribedEx(entry) {
  if (!entry) return null
  const found = EXIDX[entry.id]
  return {
    id: entry.id,
    name: found?.n || entry.name || String(entry.id || '').replace(/_/g, ' '),
    exObj: found || null,
    sets: entry.sets || 3,
    reps: entry.reps || '8-12',
    rest: entry.rest || 90,
    note: entry.note || topNoteOf(entry.id),
  }
}
