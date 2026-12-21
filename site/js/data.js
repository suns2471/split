// Workout types and the starter exercise library.
// Edit this file to change what a brand-new install starts with. Once the app
// has been opened, your own library (saved on the device) takes over.

export const TYPES = [
  { id: 'push', name: 'Push', short: 'Push', lifts: true },
  { id: 'pull', name: 'Pull', short: 'Pull', lifts: true },
  { id: 'legs', name: 'Legs', short: 'Legs', lifts: true },
  { id: 'arms', name: 'Arms and shoulders', short: 'Arms', lifts: true },
  { id: 'mobility', name: 'Mobility / light cardio', short: 'Mob', fields: ['minutes'] },
  { id: 'run', name: 'Run', short: 'Run', fields: ['miles', 'time'] },
  { id: 'yoga', name: 'Yoga', short: 'Yoga', fields: ['minutes'] },
  { id: 'bjj', name: 'Jiu jitsu', short: 'BJJ', fields: ['minutes', 'rounds', 'gi'] },
];
export const typeOf = (id) => TYPES.find((t) => t.id === id) || TYPES[0];

const ex = (id, name, tags, unit = 'reps') => ({ id, name, tags, unit });

export const STARTER_EXERCISES = [
  ex('bench', 'Bench press', ['push']),
  ex('incline-db', 'Incline dumbbell bench', ['push']),
  ex('fly', 'Chest fly', ['push']),
  ex('db-fly', 'Dumbbell chest fly', ['push']),
  ex('pushdown', 'Tricep pushdown', ['push', 'arms']),
  ex('oh-tri', 'Overhead tricep extension', ['push', 'arms']),
  ex('sa-tri', 'Single arm tricep extension', ['push', 'arms']),

  ex('row', 'Bent over row', ['pull']),
  ex('machine-row', 'Seated machine row', ['pull']),
  ex('pulldown', 'Pull down', ['pull']),
  ex('sa-row', 'Single arm row', ['pull']),
  ex('curl', 'Bicep curl', ['pull', 'arms']),
  ex('seated-curl', 'Seated dumbbell curl', ['pull', 'arms']),
  ex('preacher-hammer', 'Preacher bench hammer curl', ['pull', 'arms']),
  ex('preacher-ez', 'Preacher bench EZ bar curl', ['pull', 'arms']),
  ex('ez-7s', 'EZ bar bicep 7s', ['pull', 'arms']),
  ex('reverse-ez', 'Reverse EZ bar curl', ['pull', 'arms']),
  ex('cable-hammer', 'Cable hammer curl', ['pull', 'arms']),

  ex('shoulder-press', 'Shoulder press', ['arms']),
  ex('lat-raise', 'Lateral shoulder raise', ['arms']),
  ex('cable-raise', 'Lateral cable raise', ['arms']),

  ex('squat', 'Back squat', ['legs']),
  ex('rdl', 'Romanian deadlift', ['legs']),
  ex('leg-press', 'Leg press', ['legs']),
  ex('leg-ext', 'Leg extension', ['legs']),
  ex('leg-curl', 'Leg curl', ['legs']),
  ex('calf', 'Calf raise', ['legs']),

  ex('cable-crunch', 'Kneeling cable crunch', ['abs']),
  ex('v-up', 'Weighted V-up', ['abs']),
  ex('plank', 'Plank', ['abs'], 'sec'),
  ex('leg-raise', 'Hanging leg raise', ['abs']),
];

export const STARTER_CIRCUITS = [
  {
    id: 'c-core',
    name: 'Core circuit',
    rounds: 3,
    rest: 60,
    items: [
      { exId: 'cable-crunch', amount: 15, unit: 'reps', weight: null },
      { exId: 'v-up', amount: 12, unit: 'reps', weight: null },
      { exId: 'plank', amount: 45, unit: 'sec', weight: null },
    ],
  },
];

export const DEFAULT_SETTINGS = { rest: 90, sound: true, lastBackup: null };
