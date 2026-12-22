// Pure functions: no DOM, no storage. Covered by test/logic.test.js.

export const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dateOf = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Weeks (Sunday first) covering a month; days outside the month are null. */
export function monthGrid(year, month) {
  const lead = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= count; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

/** Number typed into a field, or null when it is blank or not a usable number. */
export function num(text) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const clock = (sec) => {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

/** Seconds on a workout's clock: time already banked plus the current run. */
export const elapsed = (c, now) => (c ? (c.ms + (c.started ? Math.max(0, now - c.started) : 0)) / 1000 : 0);

export function pace(miles, seconds) {
  if (!miles || !seconds) return null;
  return `${clock(seconds / miles)} per mile`;
}

/**
 * A pace typed on a number pad, as seconds per mile: 830 and 8:30 are both
 * 8:30, and 8 is 8:00. Null when blank or impossible.
 */
export function readPace(text) {
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(String(text ?? '').trim());
  if (!m || Number(m[2] || 0) > 59) return null;
  return Number(m[1]) * 60 + Number(m[2] || 0) || null;
}

export function cardioText(e) {
  const bits = [];
  if (e.minutes) bits.push(`${e.minutes} min`);
  if (e.pace) bits.push(`${clock(e.pace)} per mile`);
  if (e.incline != null) bits.push(`${e.incline}% incline`);
  return bits.join(', ');
}

/** What a treadmill shows for this pace, and the distance covered. */
export function cardioMath(e) {
  if (!e.pace) return '';
  const mph = `${(3600 / e.pace).toFixed(1)} mph`;
  return e.minutes ? `${mph}, ${((e.minutes * 60) / e.pace).toFixed(2)} miles` : mph;
}

const filled = (s) => s.reps != null || s.weight != null;

export function setText(s, unit) {
  const amount = s.reps == null ? '' : unit === 'sec' ? `${s.reps}s` : `${s.reps}`;
  if (s.weight == null) return unit === 'sec' ? amount : `${amount} reps`;
  if (!amount) return `${s.weight} lb`;
  return `${s.weight}×${amount}`;
}

/** Order workouts were done in: by day, then by when they were started. */
export const byTime = (a, b) => (a.date === b.date ? a.created - b.created : a.date < b.date ? -1 : 1);

/**
 * Once a day is over, sets that were typed in but never ticked count as done:
 * forgetting the tick should not lose them. Runs once per workout, so a set
 * unticked later stays that way. Returns true if the workout needs saving.
 */
export function settle(w, today) {
  if (w.settled || w.date >= today) return false;
  w.settled = true;
  for (const e of w.entries) for (const s of e.sets || []) if (s.reps != null) s.done = true;
  return true;
}

/** The latest sets logged for an exercise in any workout before this one. */
export function lastSets(workouts, exId, current) {
  let best = null;
  for (const w of workouts) {
    if (w.id === current.id || byTime(w, current) >= 0) continue;
    if (best && byTime(w, best.w) <= 0) continue;
    const sets = w.entries
      .filter((e) => e.kind === 'ex' && e.exId === exId)
      .flatMap((e) => e.sets)
      .filter((s) => s.done && filled(s));
    if (sets.length) best = { w, sets };
  }
  return best && { date: best.w.date, sets: best.sets };
}

export function lastCardio(workouts, current) {
  const w = workouts.filter((x) => x.id !== current.id && byTime(x, current) < 0 && x.entries.some((e) => e.kind === 'cardio' && cardioText(e))).sort(byTime).pop();
  return w && { date: w.date, text: cardioText(w.entries.filter((e) => e.kind === 'cardio' && cardioText(e)).pop()) };
}

/** What a blank set suggests: the same set last time, else the set above it. */
export function hint(entry, index, last) {
  const prev = last?.sets[Math.min(index, last.sets.length - 1)];
  const above = [...entry.sets.slice(0, index)].reverse().find(filled);
  const src = last && index < last.sets.length ? prev : above || prev;
  return { weight: src?.weight ?? null, reps: src?.reps ?? null };
}

export function move(list, from, to) {
  const out = list.slice();
  const [x] = out.splice(from, 1);
  out.splice(to > from ? to - 1 : to, 0, x);
  return out;
}

export function hasAbs(w, exById) {
  return w.entries.some((e) => e.kind === 'circuit' || exById(e.exId)?.tags.includes('abs'));
}

export function summary(w) {
  const bits = [];
  const f = w.fields || {};
  if (f.miles) bits.push(`${f.miles} mi`);
  if (f.seconds) bits.push(clock(f.seconds));
  if (f.minutes) bits.push(`${f.minutes} min`);
  if (f.rounds) bits.push(`${f.rounds} ${f.rounds === 1 ? 'round' : 'rounds'}`);
  if (f.gi) bits.push(f.gi === 'gi' ? 'gi' : 'no-gi');
  if (!f.seconds && !f.minutes && w.clock?.ms && !w.clock.started) bits.push(clock(Math.floor(w.clock.ms / 1000)));
  const exs = w.entries.filter((e) => e.kind === 'ex');
  const sets = exs.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  if (exs.length) bits.push(`${exs.length} ${exs.length === 1 ? 'exercise' : 'exercises'}`);
  if (sets) bits.push(`${sets} ${sets === 1 ? 'set' : 'sets'}`);
  const circuits = w.entries.filter((e) => e.kind === 'circuit').length;
  if (circuits) bits.push(circuits === 1 ? 'abs circuit' : `${circuits} abs circuits`);
  const cardio = w.entries.filter((e) => e.kind === 'cardio');
  const min = cardio.reduce((n, e) => n + (e.minutes || 0), 0);
  if (cardio.length) bits.push(min ? `${min} min cardio` : 'cardio');
  return bits.join(', ');
}

const cell = (v) => {
  let s = v == null ? '' : String(v);
  // A leading = + - @ would run as a formula when the file opens in Excel.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per set, circuit item or session, for a spreadsheet. */
export function toCsv(workouts, nameOf, typeName) {
  const rows = [['Date', 'Workout', 'Exercise', 'Circuit', 'Set or round', 'Weight (lb)', 'Reps', 'Seconds', 'Miles', 'Minutes', 'Pace (min/mile)', 'Incline (%)', 'Notes']];
  for (const w of workouts.slice().sort(byTime)) {
    const f = w.fields || {};
    const type = typeName(w.type);
    const minutes = f.minutes ?? (f.seconds || w.clock?.ms ? Math.round(((f.seconds || w.clock.ms / 1000) / 60) * 100) / 100 : null);
    const extra = [f.rounds ? `${f.rounds} rounds` : '', f.gi === 'gi' ? 'gi' : f.gi ? 'no-gi' : '', w.notes || ''].filter(Boolean).join('; ');
    rows.push([w.date, type, '', '', '', null, null, null, f.miles, minutes, f.miles && f.seconds ? clock(f.seconds / f.miles) : null, null, extra]);
    for (const e of w.entries) {
      if (e.kind === 'ex') {
        e.sets.forEach((s, i) => {
          if (!s.done) return;
          const sec = e.unit === 'sec';
          rows.push([w.date, type, nameOf(e.exId, e.name), '', i + 1, s.weight, sec ? null : s.reps, sec ? s.reps : null, null, null, null, null, i === 0 ? e.note || '' : '']);
        });
      } else if (e.kind === 'cardio') {
        const miles = e.pace && e.minutes ? Math.round(((e.minutes * 60) / e.pace) * 100) / 100 : null;
        rows.push([w.date, type, 'Cardio', '', '', null, null, null, miles, e.minutes, e.pace ? clock(e.pace) : null, e.incline, '']);
      } else {
        for (let r = 1; r <= e.done; r++) {
          for (const it of e.items) {
            const sec = it.unit === 'sec';
            rows.push([w.date, type, nameOf(it.exId, it.name), e.name, r, it.weight, sec ? null : it.amount, sec ? it.amount : null, null, null, null, null, '']);
          }
        }
      }
    }
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const n0 = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const count = (v, lo, hi, dflt) => (n0(v) == null ? dflt : Math.min(hi, Math.max(lo, Math.round(v))));
const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

export function cleanItem(i) {
  return { exId: str(i.exId), name: str(i.name), amount: n0(i.amount), unit: i.unit === 'sec' ? 'sec' : 'reps', weight: n0(i.weight) };
}
export function cleanCircuit(c) {
  return { id: str(c.id), name: str(c.name) || 'Circuit', rounds: count(c.rounds, 1, 20, 3), rest: count(c.rest, 0, 900, 60), items: arr(c.items).map(cleanItem), hidden: !!c.hidden };
}
export function cleanWorkout(w, typeIds) {
  if (!w || typeof w !== 'object' || !str(w.id) || !/^\d{4}-\d{2}-\d{2}$/.test(w.date) || !typeIds.includes(w.type)) return null;
  if (isoOf(dateOf(w.date)) !== w.date) return null;
  const f = w.fields && typeof w.fields === 'object' ? w.fields : {};
  return {
    id: str(w.id), date: w.date, type: w.type, created: n0(w.created) ?? 0, notes: str(w.notes, 5000), ...(w.settled ? { settled: true } : {}),
    ...(w.clock && typeof w.clock === 'object' ? { clock: { ms: n0(w.clock.ms) ?? 0, started: n0(w.clock.started) } } : {}),
    fields: { miles: n0(f.miles), seconds: n0(f.seconds), minutes: n0(f.minutes), rounds: n0(f.rounds), gi: ['gi', 'nogi'].includes(f.gi) ? f.gi : null },
    entries: arr(w.entries).map((e) => e.kind === 'cardio'
      ? { kind: 'cardio', id: str(e.id), minutes: n0(e.minutes), pace: n0(e.pace), incline: n0(e.incline) }
      : e.kind === 'circuit'
      ? { ...cleanCircuit(e), kind: 'circuit', id: str(e.id), from: str(e.from), done: count(e.done, 0, 20, 0) }
      : { kind: 'ex', id: str(e.id), exId: str(e.exId), name: str(e.name), unit: e.unit === 'sec' ? 'sec' : 'reps', note: str(e.note, 2000),
          sets: arr(e.sets).map((s) => ({ weight: n0(s.weight), reps: n0(s.reps), done: !!s.done })) }),
  };
}

/** Check a backup file and return clean data, or throw with a readable reason. */
export function readBackup(text, typeIds) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('That file is not a Split backup.'); }
  if (d?.app !== 'split' || !Array.isArray(d.workouts)) throw new Error('That file is not a Split backup.');
  const workouts = d.workouts.map((w) => cleanWorkout(w, typeIds)).filter(Boolean);
  const tags = [...typeIds, 'abs'];
  const exercises = arr(d.library?.exercises).filter((e) => str(e.id) && str(e.name)).map((e) => ({
    id: str(e.id), name: str(e.name), tags: (Array.isArray(e.tags) ? e.tags : []).filter((t) => tags.includes(t)), unit: e.unit === 'sec' ? 'sec' : 'reps',
    ...(n0(e.rest) != null ? { rest: count(e.rest, 0, 900, 90) } : {}), ...(e.hidden ? { hidden: true } : {}),
  }));
  const circuits = arr(d.library?.circuits).filter((c) => str(c.id)).map(cleanCircuit);
  return { workouts, exercises, circuits, skipped: d.workouts.length - workouts.length };
}
