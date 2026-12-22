import test from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, num, clock, pace, lastSets, hint, move, hasAbs, summary, toCsv, readBackup, setText, settle, elapsed, cleanWorkout, readPace, cardioMath, lastCardio } from '../site/js/logic.js';
import { TYPES, STARTER_EXERCISES, STARTER_CIRCUITS } from '../site/js/data.js';

const set = (weight, reps, done = true) => ({ weight, reps, done });
const wk = (id, date, entries = [], created = 1) => ({ id, date, type: 'push', created, notes: '', fields: {}, entries });
const bench = (...sets) => ({ kind: 'ex', id: 'e', exId: 'bench', name: 'Bench press', unit: 'reps', sets });

test('month grid starts on the right weekday and covers leap years', () => {
  const dec = monthGrid(2026, 11);
  assert.equal(dec.indexOf('2026-12-01'), 2); // Dec 1, 2026 is a Tuesday
  assert.equal(dec.filter(Boolean).length, 31);
  assert.equal(dec.length % 7, 0);
  assert.equal(monthGrid(2028, 1).filter(Boolean).length, 29);
});
test('numbers typed on a phone', () => {
  assert.equal(num(' 22.5 '), 22.5);
  assert.equal(num('22,5'), 22.5);
  for (const bad of ['', 'abc', '-5', null]) assert.equal(num(bad), null);
  assert.equal(num('0'), 0);
});
test('clock and pace', () => {
  assert.equal(clock(90), '1:30');
  assert.equal(clock(3725), '1:02:05');
  assert.equal(pace(3, 1500), '8:20 per mile');
  assert.equal(pace(1, 479.7), '8:00 per mile'); // never 7:60
  assert.equal(pace(0, 100), null);
});
test('last time ignores later workouts, unticked sets and the workout itself', () => {
  const now = wk('now', '2026-12-10', [bench(set(1, 1))]);
  const all = [wk('a', '2026-12-01', [bench(set(135, 8))]), wk('b', '2026-12-05', [bench(set(145, 6), set(145, 5, false))]), wk('c', '2026-12-08', [bench(set(150, 5, false))]), wk('d', '2026-12-20', [bench(set(999, 1))]), now];
  assert.deepEqual(lastSets(all, 'bench', now), { date: '2026-12-05', sets: [set(145, 6)] });
  assert.equal(lastSets(all, 'squat', now), null);
});
test('last time on a two-workout day uses the earlier session', () => {
  const am = wk('am', '2026-12-10', [bench(set(100, 10))], 1);
  const pm = wk('pm', '2026-12-10', [], 2);
  assert.equal(lastSets([pm, am], 'bench', pm).sets[0].weight, 100);
  assert.equal(lastSets([pm, am], 'bench', am), null);
});
test('blank sets suggest last time first, then the set above', () => {
  const last = { sets: [set(135, 8), set(145, 6)] };
  const e = bench(set(140, 8), set(null, null, false), set(null, null, false));
  assert.deepEqual(hint(e, 1, last), { weight: 145, reps: 6 });
  assert.deepEqual(hint(e, 2, last), { weight: 140, reps: 8 });
  assert.deepEqual(hint(bench(set(null, null, false)), 0, null), { weight: null, reps: null });
});
test('move treats the target as a gap', () => {
  assert.deepEqual(move(['a', 'b', 'c'], 0, 3), ['b', 'c', 'a']);
  assert.deepEqual(move(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(move(['a', 'b', 'c'], 1, 1), ['a', 'b', 'c']);
  assert.deepEqual(move(['a', 'b', 'c'], 1, 2), ['a', 'b', 'c']);
});
test('abs marker and summary', () => {
  const by = (id) => STARTER_EXERCISES.find((e) => e.id === id);
  assert.equal(hasAbs(wk('a', '2026-12-01', [bench()]), by), false);
  assert.equal(hasAbs(wk('a', '2026-12-01', [{ kind: 'circuit', items: [] }]), by), true);
  assert.equal(hasAbs(wk('a', '2026-12-01', [{ ...bench(), exId: 'v-up' }]), by), true);
  assert.equal(summary({ ...wk('a', '2026-12-01', [bench(set(1, 1), set(1, 1, false))]) }), '1 exercise, 1 set');
  assert.equal(setText(set(135, 8), 'reps'), '135×8');
  assert.equal(setText(set(null, 45), 'sec'), '45s');
});
test('spreadsheet quotes text and defuses formulas', () => {
  const w = wk('a', '2026-12-01', [bench(set(135, 8), set(135, 7, false))]);
  w.notes = '=HYPERLINK("x"), ok';
  const csv = toCsv([w], (id) => id, () => 'Push').split('\r\n');
  assert.equal(csv.length, 3);
  assert.match(csv[1], /"'=HYPERLINK\(""x""\), ok"$/);
  assert.equal(csv[2], '2026-12-01,Push,bench,,1,135,8,,,,,,');
});
test('backup round trip, and junk is refused or cleaned', () => {
  const ids = TYPES.map((t) => t.id);
  const w = wk('a', '2026-12-01', [bench(set(135, 8))]);
  const good = JSON.stringify({ app: 'split', library: { exercises: STARTER_EXERCISES, circuits: STARTER_CIRCUITS }, workouts: [w, { id: 'x', date: '2026-02-31', type: 'push' }, { id: 'y' }, null] });
  const d = readBackup(good, ids);
  assert.equal(d.workouts.length, 1);
  assert.equal(d.skipped, 3);
  assert.deepEqual(d.workouts[0].entries[0].sets, [set(135, 8)]);
  assert.deepEqual(d.exercises, STARTER_EXERCISES);
  assert.throws(() => readBackup('hello', ids), /not a Split backup/);
  assert.throws(() => readBackup('{"a":1}', ids), /not a Split backup/);
});
test('starter library is consistent', () => {
  const tags = [...TYPES.map((t) => t.id), 'abs'];
  const ids = STARTER_EXERCISES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const e of STARTER_EXERCISES) assert.ok(e.tags.length && e.tags.every((t) => tags.includes(t)), e.name);
  for (const c of STARTER_CIRCUITS) for (const i of c.items) assert.ok(ids.includes(i.exId));
});
test('typed but unticked sets count once the day is over, once only', () => {
  const w = wk('a', '2026-12-01', [bench(set(135, 8, false), set(null, null, false), set(140, null, false)), { kind: 'circuit', items: [] }]);
  assert.equal(settle(w, '2026-12-01'), false);
  assert.equal(w.entries[0].sets[0].done, false);
  assert.equal(settle(w, '2026-12-02'), true);
  assert.deepEqual(w.entries[0].sets.map((s) => s.done), [true, false, false]);
  w.entries[0].sets[0].done = false;
  assert.equal(settle(w, '2026-12-03'), false);
  assert.equal(w.entries[0].sets[0].done, false);
});
test('workout clock counts across pauses and survives a save', () => {
  assert.equal(elapsed(undefined, 5000), 0);
  assert.equal(elapsed({ ms: 60000, started: null }, 9e12), 60);
  assert.equal(elapsed({ ms: 60000, started: 1000 }, 31000), 90);
  assert.equal(elapsed({ ms: 60000, started: 9000 }, 1000), 60); // phone clock moved back
  const w = { ...wk('a', '2026-12-01', [bench(set(1, 1))]), clock: { ms: 3725000, started: null } };
  assert.deepEqual(cleanWorkout(JSON.parse(JSON.stringify(w)), ['push']).clock, w.clock);
  assert.equal(summary(w), '1:02:05, 1 exercise, 1 set');
  assert.equal(summary({ ...w, fields: { minutes: 60 } }), '60 min, 1 exercise, 1 set');
  assert.match(toCsv([w], (id) => id, () => 'Push'), /2026-12-01,Push,,,,,,,,62\.08,/);
});
test('cardio: pace typing, treadmill speed, history, export and backup', () => {
  for (const [typed, sec] of [['830', 510], ['8:30', 510], ['8', 480], ['12', 720], ['1005', 605], ['', null], ['875', null], ['8.5', null], ['0', null], ['abc', null]]) assert.equal(readPace(typed), sec, typed);
  const c = { kind: 'cardio', id: 'c', minutes: 20, pace: 510, incline: 2 };
  assert.equal(cardioMath(c), '7.1 mph, 2.35 miles');
  assert.equal(cardioMath({ minutes: 20 }), '');
  const w = wk('a', '2026-12-01', [c]);
  assert.equal(summary(w), '20 min cardio');
  assert.deepEqual(cleanWorkout(JSON.parse(JSON.stringify(w)), ['push']).entries, [c]);
  assert.deepEqual(lastCardio([w], wk('b', '2026-12-05')), { date: '2026-12-01', text: '20 min, 8:30 per mile, 2% incline' });
  assert.equal(lastCardio([w], w), undefined);
  assert.equal(toCsv([w], (id) => id, () => 'Push').split('\r\n')[2], '2026-12-01,Push,Cardio,,,,,,2.35,20,8:30,2,');
  const [head, ...rows] = toCsv([wk('z', '2026-12-01', [bench(set(1, 1)), c, { kind: 'circuit', name: 'x', done: 1, items: [{ exId: 'p', unit: 'sec', amount: 5 }] }])], (id) => id, () => 'Push').split('\r\n');
  for (const r of rows) assert.equal(r.split(',').length, head.split(',').length, r);
});
