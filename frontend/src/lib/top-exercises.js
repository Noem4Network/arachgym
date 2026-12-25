// frontend/src/lib/top-exercises.js
// Curated Top 92 internationally used, high-value exercises verified against EXDB,
// each with a concise 1-line execution cue for in-workout coaching fallback.

export const TOP_EXERCISES = [
  // Chest
  { id: 'Barbell_Bench_Press_-_Medium_Grip', note: 'Retract shoulder blades, drive feet into floor, lower bar with control to mid-chest.' },
  { id: 'Barbell_Incline_Bench_Press_-_Medium_Grip', note: 'Set bench to 30°; touch upper chest cleanly and keep elbows at ~45°.' },
  { id: 'Decline_Dumbbell_Bench_Press', note: 'Control the stretch at the bottom and press dumbbells up in a slight arc.' },
  { id: 'Cable_Chest_Press', note: 'Keep ribs down and press straight forward without shrugging shoulders.' },
  { id: 'Cable_Crossover', note: 'Soft bend in elbows; squeeze hands together in front of your lower chest.' },
  { id: 'Clock_Push-Up', note: 'Brace core in a rigid plank; lower chest close to the floor each rep.' },
  { id: 'Around_The_Worlds', note: 'Keep light weight and smooth shoulder arc for a deep pec stretch.' },
  { id: 'Bent-Arm_Dumbbell_Pullover', note: 'Keep hips low on bench and pull with lats and chest over your face.' },
  { id: 'Barbell_Guillotine_Bench_Press', note: 'Use controlled tempo and elbows wide; stop just above clavicle.' },
  { id: 'Board_Press', note: 'Stay tight through upper back and lock out explosively.' },
  { id: 'Bench_Press_-_Powerlifting', note: 'Pause briefly on chest, keep wrists stacked, and drive leg power.' },
  { id: 'Cable_Iron_Cross', note: 'Hold scapulae depressed and pull cables down with steady tension.' },

  // Back
  { id: 'Barbell_Deadlift', note: 'Bar over mid-foot, brace hard, push the floor away with flat back.' },
  { id: 'Bent_Over_Barbell_Row', note: 'Hinge to ~45°; pull bar to lower ribs and squeeze shoulder blades.' },
  { id: 'Bent_Over_Two-Dumbbell_Row', note: 'Keep torso still and drive elbows back toward your hips.' },
  { id: 'Bent_Over_Two-Dumbbell_Row_With_Palms_In', note: 'Neutral grip keeps elbows tucked for strong mid-lat activation.' },
  { id: 'Bent_Over_One-Arm_Long_Bar_Row', note: 'Brace free hand lightly; pull elbow high and pause at top.' },
  { id: 'Bent_Over_Two-Arm_Long_Bar_Row', note: 'Keep chest proud and avoid jerking up with your lower back.' },
  { id: 'Close-Grip_Front_Lat_Pulldown', note: 'Lean slightly back; drive elbows down into your sides.' },
  { id: 'Chin-Up', note: 'Start from full dead hang and pull chin cleanly over the bar.' },
  { id: 'Band_Assisted_Pull-Up', note: 'Full range of motion; lower slowly to stretch the lats.' },
  { id: 'Barbell_Shrug', note: 'Lift shoulders straight up toward ears; pause for 1 second at top.' },
  { id: 'Barbell_Shrug_Behind_The_Back', note: 'Squeeze upper traps straight upward without rolling shoulders.' },
  { id: 'Cable_Shrugs', note: 'Keep arms long and pull straight up with smooth eccentric.' },
  { id: 'Cable_Incline_Pushdown', note: 'Keep arms straight and sweep bar to thighs to isolate lats.' },
  { id: 'Bent-Arm_Barbell_Pullover', note: 'Keep slight elbow bend and control the overhead stretch.' },
  { id: 'Hyperextensions_Back_Extensions', note: 'Hinge at hips, squeeze glutes at top without over-arching.' },

  // Shoulders
  { id: 'Barbell_Shoulder_Press', note: 'Glutes tight, ribs stacked; press bar overhead over mid-foot.' },
  { id: 'Dumbbell_Shoulder_Press', note: 'Lower dumbbells to ear level and press slightly inward overhead.' },
  { id: 'Arnold_Dumbbell_Press', note: 'Rotate smoothly from palms-in to palms-out as you press up.' },
  { id: 'Kettlebell_Arnold_Press', note: 'Keep wrists neutral and core braced throughout the rotation.' },
  { id: 'Cable_Shoulder_Press', note: 'Constant cable tension; avoid arching lower back at lockout.' },
  { id: 'Alternating_Cable_Shoulder_Press', note: 'Anti-rotation core brace as you press one arm at a time.' },
  { id: 'Cable_Seated_Lateral_Raise', note: 'Lead with elbows slightly forward in the scapular plane.' },
  { id: 'Alternating_Deltoid_Raise', note: 'Control the tempo; raise to shoulder height without swinging.' },
  { id: 'Bent_Over_Low-Pulley_Side_Lateral', note: 'Keep torso steady and pull out wide to isolate side delts.' },
  { id: 'Face_Pull', note: 'Pull rope toward forehead with thumbs back and external rotation.' },
  { id: 'Cable_Rear_Delt_Fly', note: 'Sweep arms wide with slight elbow bend to hit rear delts.' },
  { id: 'Cable_Rope_Rear-Delt_Rows', note: 'Flare elbows out high and hold peak contraction for 1 second.' },
  { id: 'Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench', note: 'Relax neck on bench; lift out smoothly with pinkies up.' },
  { id: 'Barbell_Rear_Delt_Row', note: 'Use a wide grip and row toward your upper chest.' },
  { id: 'Barbell_Incline_Shoulder_Raise', note: 'Keep arms straight and protract shoulders cleanly.' },
  { id: 'Anti-Gravity_Press', note: 'Maintain strict core alignment and steady lockout.' },
  { id: 'Bradford_Rocky_Presses', note: 'Keep light weight and move smoothly over the crown of head.' },
  { id: 'Cable_Internal_Rotation', note: 'Pin elbow to your side; controlled rehab/warm-up tempo.' },

  // Legs
  { id: 'Barbell_Full_Squat', note: 'Big breath, brace core, knees track over toes to full depth.' },
  { id: 'Barbell_Squat', note: 'Sit between hips smoothly and drive evenly through mid-foot.' },
  { id: 'Box_Squat', note: 'Sit back softly onto box, keep tension, then explode up.' },
  { id: 'Barbell_Hack_Squat', note: 'Keep weight on mid-foot and drive quads hard off the floor.' },
  { id: 'Barbell_Squat_To_A_Bench', note: 'Light touch on the bench—no bouncing—then drive upward.' },
  { id: 'Box_Squat_with_Bands', note: 'Accelerate smoothly against increasing band tension.' },
  { id: 'Box_Squat_with_Chains', note: 'Maintain upright torso and aggressive hip drive at the top.' },
  { id: 'Romanian_Deadlift', note: 'Push hips straight back, keep bar close to legs until hamstring stretch.' },
  { id: 'Cable_Deadlifts', note: 'Hinge tightly and squeeze glutes hard at the lockout.' },
  { id: 'Barbell_Hip_Thrust', note: 'Tuck chin, drive through heels, hold full glute squeeze for 1s.' },
  { id: 'Barbell_Glute_Bridge', note: 'Keep ribs down and focus on posterior pelvic tilt at top.' },
  { id: 'Barbell_Walking_Lunge', note: 'Long steady strides; gently kiss back knee to the floor.' },
  { id: 'Barbell_Lunge', note: 'Keep torso upright and push cleanly through front heel.' },
  { id: 'Barbell_Side_Split_Squat', note: 'Keep trail leg straight and sit back into working hip.' },
  { id: 'Barbell_Step_Ups', note: 'Control the lowering phase and drive through the top heel.' },
  { id: 'Leg_Extensions', note: 'Lock out cleanly for 1 second at the top, lower in 2–3 seconds.' },
  { id: 'Ball_Leg_Curl', note: 'Keep hips lifted high while pulling heels toward glutes.' },
  { id: 'Cable_Hip_Adduction', note: 'Move smoothly across body without twisting your pelvis.' },
  { id: 'Calf_Press_On_The_Leg_Press_Machine', note: 'Full stretch at bottom for 1s, then press onto big toes.' },
  { id: 'Barbell_Seated_Calf_Raise', note: 'Pause at bottom to kill bounce and maximize calf stretch.' },

  // Arms
  { id: 'Barbell_Curl', note: 'Pin elbows to ribs; no hip swing on the way up.' },
  { id: 'Alternate_Incline_Dumbbell_Curl', note: 'Let arms hang behind torso for a deep long-head bicep stretch.' },
  { id: 'Alternate_Hammer_Curl', note: 'Neutral grip targets brachialis and forearms; control the drop.' },
  { id: 'Cable_Preacher_Curl', note: 'Keep triceps glued to pad and lower all the way with control.' },
  { id: 'Cable_Hammer_Curls_-_Rope_Attachment', note: 'Pull rope apart slightly at the top for extra contraction.' },
  { id: 'Barbell_Curls_Lying_Against_An_Incline', note: 'Chest supported to eliminate momentum and isolate biceps.' },
  { id: 'Bench_Dips', note: 'Keep shoulders down away from ears and lower to 90° elbows.' },
  { id: 'Band_Skull_Crusher', note: 'Keep upper arms angled slightly back and extend cleanly.' },
  { id: 'Cable_Lying_Triceps_Extension', note: 'Keep elbows fixed and squeeze hard at full extension.' },
  { id: 'Cable_Incline_Triceps_Extension', note: 'Full overhead stretch before extending elbows straight.' },
  { id: 'Cable_One_Arm_Tricep_Extension', note: 'Lock upper arm still and finish with full elbow extension.' },
  { id: 'Cable_Rope_Overhead_Triceps_Extension', note: 'Keep ribs down and flare rope slightly at the top.' },
  { id: 'Cable_Wrist_Curl', note: 'Keep forearms pinned and curl slowly through full wrist range.' },
  { id: 'Farmers_Walk', note: 'Stand tall, shoulders packed down, brisk controlled steps.' },

  // Core / Waist
  { id: 'Plank', note: 'Squeeze glutes and quads; pull elbows mentally toward toes.' },
  { id: 'Hanging_Leg_Raise', note: 'Curl pelvis up at the top—don’t just swing your legs.' },
  { id: 'Cable_Crunch', note: 'Round spine smoothly toward hips; keep hips locked in place.' },
  { id: 'Cable_Seated_Crunch', note: 'Exhale hard as you crunch ribcage down toward pelvis.' },
  { id: 'Cable_Reverse_Crunch', note: 'Lift hips slightly off bench with slow, controlled lowering.' },
  { id: 'Bosu_Ball_Cable_Crunch_With_Side_Bends', note: 'Control rotation and brace core throughout the arc.' },
  { id: 'Cable_Russian_Twists', note: 'Rotate through ribcage while keeping lower back braced.' },
  { id: 'Cable_Judo_Flip', note: 'Pivot hips cleanly and finish with powerful core brace.' },
  { id: 'Barbell_Ab_Rollout', note: 'Keep posterior pelvic tilt; stop before lower back sags.' },
  { id: 'Barbell_Ab_Rollout_-_On_Knees', note: 'Tuck tailbone under and pull back smoothly with abs.' },
  { id: 'Barbell_Rollout_from_Bench', note: 'Maintain hollow-body position throughout the rollout.' },
  { id: 'Barbell_Side_Bend', note: 'Move purely laterally; avoid leaning forward or backward.' },
  { id: 'Bench_Press_with_Chains', note: 'Drive through sticking point as chain load increases.' },
]

export const TOP_IDS = new Set(TOP_EXERCISES.map(e => e.id))
export const TOP_META = Object.fromEntries(TOP_EXERCISES.map(e => [e.id, e]))
export const TOP_RANK = Object.fromEntries(TOP_EXERCISES.map((e, i) => [e.id, i]))

export function topNoteOf(id) {
  return TOP_META[id]?.note || ''
}
