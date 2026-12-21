// Everything is saved on this device, one record per workout, so logging a set
// rewrites only that workout.
import { STARTER_EXERCISES, STARTER_CIRCUITS, DEFAULT_SETTINGS, TYPES } from './data.js';
import { byTime, cleanWorkout, isoOf, readBackup, settle } from './logic.js';

const W = 'split:w:';
const LIB = 'split:library';
const SET = 'split:settings';
const typeIds = TYPES.map((t) => t.id);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

let mem = false; // true when the browser refuses storage
let onError = () => {};
export const onSaveError = (fn) => { onError = fn; };

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
function write(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { mem = true; onError(); return false; }
}
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* nothing stored */ } };

const workouts = new Map();
try {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k.startsWith(W)) continue;
    const w = cleanWorkout(read(k), typeIds);
    if (w) workouts.set(w.id, w);
  }
} catch { mem = true; }

export const library = read(LIB) || { exercises: structuredClone(STARTER_EXERCISES), circuits: structuredClone(STARTER_CIRCUITS) };
export const settings = { ...DEFAULT_SETTINGS, ...(read(SET) || {}) };

export const storageWorks = () => !mem;
export const allWorkouts = () => [...workouts.values()];
export const getWorkout = (id) => workouts.get(id);
export const workoutsOn = (date) => allWorkouts().filter((w) => w.date === date).sort(byTime);

export function saveWorkout(w) { workouts.set(w.id, w); return write(W + w.id, w); }
export function deleteWorkout(id) { workouts.delete(id); drop(W + id); }
export const saveLibrary = () => write(LIB, library);
export const saveSettings = () => write(SET, settings);

export const exById = (id) => library.exercises.find((e) => e.id === id);
export const nameOf = (id, fallback) => exById(id)?.name || fallback || 'Deleted exercise';

export function settleAll() {
  const today = isoOf(new Date());
  for (const w of workouts.values()) if (settle(w, today)) saveWorkout(w);
}
settleAll();

export function newWorkout(date, type) {
  const w = { id: uid(), date, type, created: Date.now(), notes: '', fields: {}, entries: [] };
  saveWorkout(w);
  return w;
}

export const backupText = () => JSON.stringify({ app: 'split', version: 1, saved: new Date().toISOString(), library, workouts: allWorkouts().sort(byTime) });

/** Merge a backup in: records in the file win, nothing else is removed. */
export function restore(text) {
  const d = readBackup(text, typeIds);
  const merge = (mine, theirs) => {
    const m = new Map(mine.map((x) => [x.id, x]));
    for (const x of theirs) m.set(x.id, x);
    return [...m.values()];
  };
  library.exercises = merge(library.exercises, d.exercises);
  library.circuits = merge(library.circuits, d.circuits);
  let ok = saveLibrary();
  for (const w of d.workouts) ok = saveWorkout(w) && ok;
  if (!ok) throw new Error('This device ran out of space, so the backup was only partly restored.');
  return d;
}

// Another tab or window saved something: pick it up instead of overwriting it.
export function onOutsideChange(fn) {
  addEventListener('storage', (e) => {
    if (!e.key) return;
    if (e.key.startsWith(W)) {
      const id = e.key.slice(W.length);
      const w = e.newValue && cleanWorkout(JSON.parse(e.newValue), typeIds);
      if (w) workouts.set(id, w); else workouts.delete(id);
    } else if (e.key === LIB && e.newValue) Object.assign(library, JSON.parse(e.newValue));
    else if (e.key === SET && e.newValue) Object.assign(settings, JSON.parse(e.newValue));
    else return;
    fn();
  });
}
