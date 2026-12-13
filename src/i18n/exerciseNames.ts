// Built-in exercise names are shown in English in every language (gym equipment and most
// lifters use the English names). Cues and routine names stay localized.
export const EXERCISE_NAMES = {
  'd1-ohp': 'Barbell Overhead Press',
  'd1-pullup': 'Weighted Pull-up',
  'd1-dip': 'Parallel Bar Dip',
  'd1-lat-raise': 'Machine Lateral Raise',
  'd1-oh-tri': 'Cable Overhead Triceps Extension',
  'd1-preacher': 'EZ-Bar Preacher Curl',
  'd2-bss': 'Bulgarian Split Squat',
  'd2-hyperext': 'Weighted Hyperextension',
  'd2-leg-ext': 'Leg Extension',
  'd2-calf': 'Smith Machine Calf Raise',
  'd2-rev-crunch': 'Reverse Incline Crunch',
  'd3-lying-raise': 'Lying Cable Lateral Raise',
  'd3-row': 'Plate-Loaded Row (Flat)',
  'd3-incline': 'Incline Dumbbell Press',
  'd3-incline-curl': 'Seated Incline Dumbbell Curl',
  'd3-lying-tri': 'Lying Dumbbell Triceps Extension',
  // Keep the original ID so existing workout history and prefill matching stay intact.
  'd4-pendulum': 'Hack Squat',
  'd4-leg-curl': 'Seated Leg Curl',
  'd4-pulldown': 'Cable Straight-Arm Pulldown',
  'd4-hammer': 'Dumbbell Hammer Curl',
  'd4-rope': 'Cable Rope Triceps Extension',
  'd4-cable-crunch': 'Kneeling Cable Crunch',
} as const
