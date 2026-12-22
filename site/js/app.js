import { TYPES, typeOf } from './data.js';
import { h, icon, plate } from './dom.js';
import { draggable } from './dnd.js';
import * as store from './store.js';
import * as timer from './timer.js';
import { cardioMath, cardioText, clock, dateOf, elapsed, hasAbs, hint, isoOf, lastCardio, lastSets, monthGrid, move, num, pace, readPace, setText, summary, toCsv } from './logic.js';
import { sheet, openLibrary, openSettings, editExercise, editCircuit, itemText } from './sheets.js';

const $ = (id) => document.getElementById(id);
const { settings, library, exById, nameOf } = store;
const today = () => isoOf(new Date());
const longDate = (iso) => dateOf(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const shortDate = (iso) => dateOf(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

let day = today();
let shown = dateOf(day); // any date in the month on screen
let workout = null;
let tab = 'type';

// ---------- Month ----------

function renderMonth() {
  const y = shown.getFullYear();
  const m = shown.getMonth();
  const now = today();
  $('month-name').textContent = shown.toLocaleDateString('en-US', { month: y === new Date().getFullYear() ? 'long' : 'short' });
  $('month-year').textContent = y === new Date().getFullYear() ? '' : y;
  $('to-today').hidden = isoOf(shown).slice(0, 7) === now.slice(0, 7) && day === now;

  const byDay = Map.groupBy ? Map.groupBy(store.allWorkouts(), (w) => w.date) : store.allWorkouts().reduce((a, w) => a.set(w.date, [...(a.get(w.date) || []), w]), new Map());
  const counts = {};
  let absDays = 0;
  $('grid').replaceChildren(...monthGrid(y, m).map((iso) => {
    if (!iso) return h('span');
    const list = (byDay.get(iso) || []).sort((a, b) => a.created - b.created);
    const abs = list.some((w) => hasAbs(w, exById));
    list.forEach((w) => { counts[w.type] = (counts[w.type] || 0) + 1; });
    if (abs) absDays++;
    const names = list.map((w) => typeOf(w.type).name);
    const label = list.length > 2 ? `${list.length} logged` : list.map((w) => typeOf(w.type).short).join('/');
    return h('button.day', {
      type: 'button', 'data-day': iso, disabled: iso > now,
      'aria-pressed': String(iso === day), 'aria-current': iso === now ? 'date' : null,
      'aria-label': [longDate(iso), names.join(' and ') || 'nothing logged', abs && 'with abs'].filter(Boolean).join(', '),
      onclick: () => { day = iso; renderMonth(); },
    },
    h('span.disc', list.length ? plate(list.map((w) => w.type), abs) : null, h('b', String(Number(iso.slice(8))))),
    h('small', label || (iso === now ? 'Today' : '')));
  }));

  const tally = TYPES.filter((t) => counts[t.id]).map((t) => h('li', { 'data-t': t.id }, h('i.dot'), `${t.short} `, h('b', String(counts[t.id]))));
  if (absDays) tally.push(h('li', h('i.dot.steel'), 'Abs ', h('b', String(absDays))));
  $('tally').replaceChildren(...tally);
  renderDay();
  renderNudge();
}

function renderDay() {
  $('day-name').textContent = longDate(day);
  const list = store.workoutsOn(day);
  $('day-list').replaceChildren(...list.map((w) => h('button.logged', { type: 'button', onclick: () => open(w.id), 'data-t': w.type, 'aria-current': workout?.id === w.id ? 'true' : null },
    plate([w.type], hasAbs(w, exById)),
    h('span', h('b', typeOf(w.type).name), h('small', summary(w) || 'No details yet')),
    icon('next'))));
  paintPicker();
}

function paintPicker() {
  const t = typeOf($('pick').value);
  $('add').dataset.t = t.id;
  $('add-button').textContent = store.workoutsOn(day).length ? 'Add another' : 'Log workout';
}

function goMonth(by) {
  shown = new Date(shown.getFullYear(), shown.getMonth() + by, 1);
  renderMonth();
}

// ---------- Moving between the calendar and a workout ----------

function open(id) {
  if (workout?.id === id) return;
  if (location.hash.length > 1) history.replaceState(null, '', `#${id}`);
  else history.pushState({ inApp: true }, '', `#${id}`);
  route();
}
function close() {
  if (history.state?.inApp) history.back();
  else { history.replaceState(null, '', location.pathname + location.search); route(); }
}
function route() {
  const next = store.getWorkout(location.hash.slice(1)) || null;
  const changed = next?.id !== workout?.id;
  workout = next;
  document.body.dataset.view = workout ? 'session' : 'month';
  if (workout) {
    day = workout.date;
    shown = dateOf(day);
    if (changed) { tab = typeOf(workout.type).lifts ? 'type' : 'abs'; }
    renderSession();
    if (changed) $('scroller').scrollTop = 0;
  }
  paintTimer();
  renderMonth();
}

// ---------- Workout ----------

const save = () => { store.saveWorkout(workout); if (matchMedia('(min-width: 900px)').matches) renderMonth(); };

function renderSession() {
  $('session').dataset.t = workout.type;
  $('tray').dataset.t = workout.type;
  $('timer').dataset.t = workout.type;
  $('type').value = workout.type;
  $('session-date').textContent = longDate(workout.date);
  renderFields();
  renderEntries();
  renderTray();
}

function numberField(id, label, value, onchange, wide) {
  return h(wide ? 'label.wide' : 'label', h('span', label), h('input', {
    id, inputmode: 'decimal', autocomplete: 'off', value: value ?? '', onfocus: (e) => e.target.select(),
    oninput: (e) => onchange(num(e.target.value)),
  }));
}

function renderFields() {
  const f = workout.fields;
  const list = typeOf(workout.type).fields || [];
  const out = [];
  const paceLine = h('output.pace');
  const showPace = () => { paceLine.textContent = pace(f.miles, f.seconds) || ''; };
  if (list.includes('miles')) out.push(numberField('f-miles', 'Miles', f.miles, (v) => { f.miles = v; showPace(); save(); }));
  if (list.includes('time')) {
    const set = () => {
      const m = num($('f-min').value); const sec = num($('f-sec').value);
      f.seconds = m == null && sec == null ? null : Math.round((m || 0) * 60 + (sec || 0));
      showPace(); save();
    };
    out.push(numberField('f-min', 'Minutes', f.seconds != null ? Math.floor(f.seconds / 60) : null, set));
    out.push(numberField('f-sec', 'Seconds', f.seconds != null ? f.seconds % 60 : null, set));
    out.push(paceLine);
  }
  if (list.includes('minutes')) out.push(numberField('f-minutes', 'Minutes', f.minutes, (v) => { f.minutes = v; save(); }));
  if (list.includes('rounds')) out.push(numberField('f-rounds', 'Rounds rolled', f.rounds, (v) => { f.rounds = v; save(); }));
  if (list.includes('gi')) {
    out.push(h('div.choice', { role: 'group', 'aria-label': 'Gi or no-gi' }, [['gi', 'Gi'], ['nogi', 'No-gi']].map(([v, t]) =>
      h('button', { type: 'button', 'aria-pressed': String(f.gi === v), onclick: () => { f.gi = f.gi === v ? null : v; save(); renderFields(); } }, t))));
  }
  showPace();
  $('fields').replaceChildren(...out);
  $('fields').hidden = !out.length;
  $('notes').value = workout.notes;
}

// The rest button uses the rest time of whatever was ticked off last.
let lastDone = null;
const restFor = (e) => exById(e.exId)?.rest ?? settings.rest;

function setRow(e, i, last) {
  const st = e.sets[i];
  const hp = hint(e, i, last);
  const isPast = workout.date < today();
  const show = (v) => (v == null ? '' : String(v));
  const field = (key, label) => h('input', {
    inputmode: 'decimal', autocomplete: 'off', value: show(st[key]), placeholder: show(hp[key]),
    'aria-label': `${nameOf(e.exId, e.name)}, set ${i + 1}, ${label}`, 'data-k': key,
    onfocus: (ev) => ev.target.select(),
    oninput: (ev) => {
      st[key] = num(ev.target.value);
      ev.target.toggleAttribute('data-bad', st[key] == null && ev.target.value.trim() !== '');
      save();
    },
    onchange: () => {
      // Filling in a day that has already gone: there is nothing to tick off live.
      if (isPast && key === 'reps' && st.reps != null && !st.done) { st.done = true; }
      save(); renderEntry(e);
    },
  });
  const tick = h('button.tick', {
    type: 'button', 'aria-pressed': String(st.done), 'aria-label': `Set ${i + 1} done`,
    onclick: () => {
      if (st.done) { st.done = false; save(); renderEntry(e); return; }
      st.weight ??= hp.weight;
      st.reps ??= hp.reps;
      if (st.reps == null) { row.querySelector('[data-k=reps]').focus(); return; }
      st.done = true;
      save(); renderEntry(e);
      lastDone = { id: workout.id, rest: restFor(e), label: nextUp(e, i) };
    },
  }, icon('check'));
  const row = h(st.done ? 'li.done' : 'li', h('span.n', String(i + 1)), field('weight', 'pounds'), field('reps', e.unit === 'sec' ? 'seconds' : 'reps'), tick);
  return row;
}

function nextUp(e, i) {
  if (e.sets.slice(i + 1).some((x) => !x.done)) return `Next: ${nameOf(e.exId, e.name)}, set ${i + 2}`;
  const after = workout.entries.slice(workout.entries.indexOf(e) + 1).find((x) => (x.kind === 'ex' ? x.sets.some((y) => !y.done) : x.done < x.rounds));
  return after ? `Next: ${after.kind === 'ex' ? nameOf(after.exId, after.name) : after.name}` : '';
}

function entryHead(e, name) {
  const grip = h('button.grip', {
    type: 'button', 'aria-label': `Move ${name}. Drag, or press the up and down arrow keys`,
    onkeydown: (ev) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[ev.key];
      if (!by) return;
      ev.preventDefault();
      const i = workout.entries.indexOf(e);
      const to = i + by;
      if (to < 0 || to >= workout.entries.length) return;
      workout.entries = move(workout.entries, i, by > 0 ? to + 1 : to);
      save(); renderEntries();
      document.querySelector(`[data-entry="${e.id}"] .grip`)?.focus();
    },
  }, icon('grip'));
  draggable(grip, {
    lift: 'any', list: $('entries'), scroller: $('scroller'), rows: entryRows,
    source: () => grip.closest('.entry'),
    onDrop: (to) => { workout.entries = move(workout.entries, workout.entries.indexOf(e), to); save(); renderEntries(); },
  });
  return h('header', grip, h('h3', name), h('button.icon', { type: 'button', 'aria-label': `Options for ${name}`, onclick: () => entryMenu(e, name) }, icon('more')));
}

function exerciseEntry(e) {
  const name = nameOf(e.exId, e.name);
  const last = lastSets(store.allWorkouts(), e.exId, workout);
  return h('article.entry', { 'data-entry': e.id },
    entryHead(e, name),
    last && h('p.last', h('span', `${shortDate(last.date)}: ${last.sets.map((x) => setText(x, e.unit)).join(', ')}`)),
    e.note && h('p.note', e.note),
    e.sets.length > 0 && h('div.cols', { 'aria-hidden': 'true' }, h('span', 'Set'), h('span', 'lb'), h('span', e.unit === 'sec' ? 'Seconds' : 'Reps'), h('span', 'Done')),
    h('ol.sets', e.sets.map((_, i) => setRow(e, i, last))),
    h('footer',
      h('button.text', { type: 'button', onclick: () => { e.sets.push({ weight: null, reps: null, done: false }); save(); renderEntry(e); } }, icon('plus'), 'Add set'),
      e.sets.length > 0 && h('button.text.quiet', { type: 'button', onclick: () => {
        const gone = e.sets.pop(); save(); renderEntry(e);
        if (gone.done) toast(`Set ${e.sets.length + 1} removed`, () => { e.sets.push(gone); save(); renderEntry(e); });
      } }, 'Remove set')));
}

function circuitEntry(e) {
  return h('article.entry.circuit', { 'data-entry': e.id },
    entryHead(e, e.name),
    h('ul.items', e.items.map((it) => h('li', itemText(it)))),
    h('div.rounds', { role: 'group', 'aria-label': 'Rounds done' }, h('span', 'Round'), Array.from({ length: e.rounds }, (_, i) => h('button.tick', {
      type: 'button', 'aria-pressed': String(i < e.done), 'aria-label': `Round ${i + 1} done`,
      onclick: () => {
        const wasDone = i < e.done;
        e.done = wasDone ? i : i + 1;
        save(); renderEntry(e);
        if (!wasDone) lastDone = { id: workout.id, rest: e.rest, label: e.done < e.rounds ? `Next: ${e.name}, round ${e.done + 1}` : '' };
      },
    }, String(i + 1)))),
    h('footer', h('button.text', { type: 'button', onclick: () => editCircuit(e, { today: true, done: (c) => {
      Object.assign(e, { name: c.name, rounds: c.rounds, rest: c.rest, items: c.items, done: Math.min(e.done, c.rounds) }); save(); renderEntry(e);
    } }) }, 'Change for today')));
}

function cardioEntry(e) {
  const last = lastCardio(store.allWorkouts(), workout);
  const maths = h('output.maths', cardioMath(e));
  const field = (label, value, mode, onchange, attrs = {}) => h('label', h('span', label), h('input', {
    inputmode: mode, autocomplete: 'off', value: value ?? '', ...attrs, onfocus: (ev) => ev.target.select(),
    oninput: (ev) => {
      const v = onchange(ev.target.value);
      ev.target.toggleAttribute('data-bad', v == null && ev.target.value.trim() !== '');
      maths.textContent = cardioMath(e);
      save();
    },
  }));
  return h('article.entry', { 'data-entry': e.id },
    entryHead(e, 'Cardio'),
    last && h('p.last', `${shortDate(last.date)}: ${last.text}`),
    h('div.cardio',
      field('Minutes', e.minutes, 'decimal', (v) => (e.minutes = num(v))),
      field('Pace per mile', e.pace && clock(e.pace), 'numeric', (v) => (e.pace = readPace(v)), { placeholder: '8:30', onchange: (ev) => { if (e.pace) ev.target.value = clock(e.pace); } }),
      field('Incline %', e.incline, 'decimal', (v) => (e.incline = num(v)))),
    maths);
}

const drawEntry = (e) => ({ ex: exerciseEntry, circuit: circuitEntry, cardio: cardioEntry })[e.kind](e);
const entryRows = () => [...$('entries').querySelectorAll('.entry')];

function renderEntries() {
  $('entries').replaceChildren(...workout.entries.map(drawEntry));
  $('empty').hidden = workout.entries.length > 0 || !typeOf(workout.type).lifts;
}

// Redraw one exercise without stealing the cursor: a phone's keyboard closes
// if the field it is typing into is replaced.
function renderEntry(e) {
  const old = document.querySelector(`[data-entry="${e.id}"]`);
  if (!old) return;
  const redraw = () => {
    const now = document.querySelector(`[data-entry="${e.id}"]`);
    if (!now || !workout?.entries.includes(e)) return;
    const f = now.contains(document.activeElement) ? document.activeElement : null;
    const list = 'input,button';
    const at = f ? [...now.querySelectorAll(list)].indexOf(f) : -1;
    const isInput = f?.tagName === 'INPUT';
    const fresh = drawEntry(e);
    now.replaceWith(fresh);
    const target = fresh.querySelectorAll(list)[at];
    if (f && (target?.tagName === 'INPUT') === isInput) target?.focus({ preventScroll: true });
  };
  // `change` fires while focus is moving to the next field; wait for it to land.
  setTimeout(redraw, 0);
}

function addEntry(kind, id, at = workout.entries.length) {
  let e;
  if (kind === 'cardio') e = { kind, id: store.uid(), minutes: null, pace: null, incline: null };
  else if (kind === 'circuit') {
    const c = library.circuits.find((x) => x.id === id);
    e = { kind, id: store.uid(), from: c.id, name: c.name, rounds: c.rounds, rest: c.rest, items: structuredClone(c.items).map((i) => ({ ...i, name: nameOf(i.exId) })), done: 0 };
  } else {
    const x = exById(id);
    const last = lastSets(store.allWorkouts(), id, workout);
    e = { kind: 'ex', id: store.uid(), exId: id, name: x.name, unit: x.unit, note: '', sets: Array.from({ length: last?.sets.length || 1 }, () => ({ weight: null, reps: null, done: false })) };
  }
  workout.entries.splice(at, 0, e);
  save(); renderEntries(); renderTray();
  const el = document.querySelector(`[data-entry="${e.id}"]`);
  el.classList.add('fresh');
  el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

function entryMenu(e, name) {
  const ex = e.kind === 'ex' && exById(e.exId);
  const note = h('textarea', { rows: 2, id: 'm-note', value: e.note || '', placeholder: 'Seat height, grip, how it felt' });
  sheet(name, (done) => [
    ex && h('label.field', h('span', 'Note for this workout'), note),
    ex && h('button.row', { type: 'button', onclick: () => { done(); editExercise(ex, refresh); } }, h('span', 'Rest, name and days'), h('small', clock(ex.rest ?? settings.rest))),
    h('button.row.danger', { type: 'button', onclick: () => { done(); removeEntry(e, name); } }, 'Remove from this workout'),
  ], { onclose: () => { if (ex && note.value !== (e.note || '')) { e.note = note.value.trim(); save(); renderEntry(e); } } });
}

function removeEntry(e, name) {
  const w = workout;
  const i = w.entries.indexOf(e);
  w.entries.splice(i, 1);
  save(); renderEntries(); renderTray();
  toast(`${name} removed`, () => { w.entries.splice(i, 0, e); store.saveWorkout(w); if (workout === w) { renderEntries(); renderTray(); } renderMonth(); });
}

// ---------- Tray ----------

function renderTray() {
  const t = typeOf(workout.type);
  const visible = library.exercises.filter((e) => !e.hidden);
  const mine = visible.filter((e) => e.tags.includes(t.id));
  const tabs = [(t.lifts || mine.length) && ['type', t.short], ['abs', 'Abs'], ['all', 'All']].filter(Boolean);
  if (!tabs.some(([id]) => id === tab)) tab = tabs[0][0];
  $('tabs').replaceChildren(...tabs.map(([id, name]) => h('button', { type: 'button', 'aria-pressed': String(tab === id), onclick: () => { tab = id; renderTray(); $('chips').scrollLeft = 0; } }, name)));

  if (t.id !== 'run') {
    const cardio = h('button.cardio-add', { type: 'button', 'aria-label': 'Add cardio', onclick: () => addEntry('cardio') }, icon('plus'), 'Cardio');
    draggable(cardio, { lift: 'up', list: $('entries'), scroller: $('scroller'), rows: entryRows, onDrop: (at) => addEntry('cardio', null, at) });
    $('tabs').append(cardio);
  }

  const used = new Set(workout.entries.map((e) => (e.kind === 'ex' ? e.exId : e.from)));
  const chip = (kind, id, name) => {
    const el = h(kind === 'circuit' ? 'button.chip.circuit' : 'button.chip', { type: 'button', 'data-used': used.has(id), 'aria-label': `Add ${name}`, onclick: () => addEntry(kind, id) },
      used.has(id) && icon('check'), name);
    draggable(el, { lift: 'up', list: $('entries'), scroller: $('scroller'), rows: entryRows, onDrop: (at) => addEntry(kind, id, at) });
    return el;
  };
  const make = (label, fn) => h('button.chip.new', { type: 'button', onclick: fn }, icon('plus'), label);
  const chips = [];
  if (tab === 'abs') {
    chips.push(...library.circuits.filter((c) => !c.hidden).map((c) => chip('circuit', c.id, c.name)));
    chips.push(...visible.filter((e) => e.tags.includes('abs')).map((e) => chip('ex', e.id, e.name)));
    chips.push(make('New circuit', () => editCircuit(null, { done: () => renderTray() })));
    chips.push(make('New abs exercise', () => editExercise({ tags: ['abs'] }, () => renderTray())));
  } else {
    const list = tab === 'all' ? visible.slice().sort((a, b) => a.name.localeCompare(b.name)) : mine;
    chips.push(...list.map((e) => chip('ex', e.id, e.name)));
    chips.push(make('New exercise', () => editExercise({ tags: tab === 'all' ? [] : [t.id] }, () => renderTray())));
  }
  const at = $('chips').scrollLeft;
  $('chips').replaceChildren(...chips);
  $('chips').scrollLeft = at;
}

// ---------- Rest timer ----------

// The ribbon shows the rest countdown while there is one, with the workout clock
// beneath it, and otherwise the workout clock on its own.
const running = () => store.allWorkouts().find((w) => w.clock?.started);
const onClock = () => (workout?.clock ? workout : running());
let clockTick = null;

function paintTimer() {
  const t = timer.current();
  const w = onClock();
  const live = !!w?.clock.started;
  const time = w && clock(Math.floor(elapsed(w.clock, Date.now())));
  $('timer').hidden = !t && !w;
  $('timer').classList.toggle('resting', !!t);
  $('timer').classList.toggle('paused', !t && !live);
  for (const id of ['t-fill', 't-less', 't-more', 't-stop']) $(id).hidden = !t;
  $('t-toggle').hidden = !!t || !w;
  $('t-reset').hidden = !!t || !w || live;
  if (t) {
    const l = timer.left();
    $('t-left').textContent = clock(Math.ceil(l));
    $('t-next').textContent = t.label || 'Rest';
    $('t-clock').textContent = w ? `${time} ${live ? 'total' : 'paused'}` : '';
    $('t-fill').style.transform = `scaleX(${Math.max(0, Math.min(1, l / t.total))})`;
  } else if (w) {
    $('t-left').textContent = time;
    $('t-next').textContent = live ? 'Workout time' : 'Paused';
    $('t-clock').textContent = '';
    $('t-toggle').textContent = live ? 'Pause' : 'Resume';
  }
  const mine = !!workout?.clock?.started;
  if ($('play').dataset.on !== String(mine)) {
    $('play').dataset.on = String(mine);
    $('play').replaceChildren(icon(mine ? 'pause' : 'play'));
    $('play').setAttribute('aria-label', mine ? 'Pause workout timer' : 'Start workout timer');
  }
  if (!!running() !== !!clockTick) {
    clearInterval(clockTick);
    clockTick = running() ? setInterval(paintTimer, 250) : null;
  }
}

function pauseClock(w) {
  w.clock = { ms: Math.round(elapsed(w.clock, Date.now()) * 1000), started: null };
  store.saveWorkout(w);
}
function toggleClock(w) {
  if (w.clock?.started) pauseClock(w);
  else {
    const other = running();
    if (other) pauseClock(other); // you can only be in one workout at a time
    w.clock = { ms: w.clock?.ms || 0, started: Date.now() };
    store.saveWorkout(w);
  }
  paintTimer(); renderMonth();
}
function resetClock(w) {
  const was = w.clock;
  delete w.clock;
  store.saveWorkout(w); paintTimer(); renderMonth();
  toast('Workout timer reset', () => { w.clock = was; store.saveWorkout(w); paintTimer(); renderMonth(); });
}

// ---------- Odds and ends ----------

let toastTimer;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(h('span', text), undo ? h('button', { type: 'button', onclick: () => { $('toast').hidden = true; undo(); } }, 'Undo') : '');
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

export function refresh() {
  if (workout && !store.getWorkout(workout.id)) { route(); return; }
  if (workout) { workout = store.getWorkout(workout.id); renderSession(); }
  $('pick').value = settings.type || $('pick').value;
  renderMonth(); paintTimer();
}

async function saveFile(name, text, type) {
  if (window.SPLIT_PREVIEW) {
    try { await navigator.clipboard.writeText(text); toast('Copied. The installed app saves a file instead.'); } catch { toast('This preview cannot save files.'); }
    return false;
  }
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
async function backUp() {
  if (await saveFile(`split-backup-${today()}.json`, store.backupText(), 'application/json')) {
    settings.lastBackup = Date.now(); store.saveSettings(); renderNudge(); return true;
  }
  return false;
}
const exportCsv = () => saveFile(`split-workouts-${today()}.csv`, '\ufeff' + toCsv(store.allWorkouts(), nameOf, (id) => typeOf(id).name), 'text/csv');

function renderNudge() {
  const since = settings.lastBackup || 0;
  const unsaved = store.allWorkouts().filter((w) => w.created > since).length;
  $('nudge').hidden = window.SPLIT_PREVIEW || unsaved < 10;
  $('nudge-text').textContent = since ? `${unsaved} workouts since your last backup.` : `${unsaved} workouts, and no backup yet.`;
}

const settingsSheet = () => openSettings({ backUp, exportCsv, restore: async (file) => {
  const d = store.restore(await file.text());
  refresh();
  const n = d.workouts.length;
  toast(`${n} ${n === 1 ? 'workout' : 'workouts'} restored${d.skipped ? `, ${d.skipped} unreadable` : ''}`);
}, library: () => openLibrary(refresh) });

// ---------- Start ----------

for (const id of ['pick', 'type']) $(id).append(...TYPES.map((t) => h('option', { value: t.id }, t.name)));
$('pick').value = settings.type || 'push';
$('pick').onchange = () => { settings.type = $('pick').value; store.saveSettings(); paintPicker(); };
$('add').onsubmit = (e) => { e.preventDefault(); open(store.newWorkout(day, $('pick').value).id); };
$('prev').onclick = () => goMonth(-1);
$('next').onclick = () => goMonth(1);
$('to-today').onclick = () => { day = today(); shown = new Date(); renderMonth(); };
$('gear').onclick = settingsSheet;
$('nudge-go').onclick = backUp;
$('back').onclick = close;
$('type').onchange = () => { workout.type = $('type').value; tab = typeOf(workout.type).lifts ? 'type' : 'abs'; save(); renderSession(); };
$('notes').oninput = () => { workout.notes = $('notes').value; save(); };
$('rest').onclick = () => (lastDone?.id === workout.id ? timer.start(lastDone.rest || settings.rest, lastDone.label) : timer.start(settings.rest));
$('t-less').onclick = () => timer.adjust(-15);
$('t-more').onclick = () => timer.adjust(15);
$('t-stop').onclick = timer.stop;
$('play').onclick = () => toggleClock(workout);
$('t-toggle').onclick = () => toggleClock(onClock());
$('t-reset').onclick = () => resetClock(onClock());
$('delete').onclick = () => {
  const w = workout;
  store.deleteWorkout(w.id);
  close();
  toast(`${typeOf(w.type).name} deleted`, () => { store.saveWorkout(w); renderMonth(); paintTimer(); });
};
addEventListener('popstate', route);
addEventListener('hashchange', route);
store.onSaveError(() => toast('This could not be saved on this device. Check free space, or private browsing.'));
store.onOutsideChange(refresh);
timer.init(paintTimer);
navigator.storage?.persist?.();

// A home-screen app can stay open for days: move "today" along with the date.
let lastSeen = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || today() === lastSeen) return;
  if (day === lastSeen && !workout) { day = today(); shown = new Date(); }
  lastSeen = today();
  store.settleAll();
  if (workout) renderSession();
  renderMonth();
});

route();
if (!store.storageWorks()) toast('This browser is not letting the app save. Turn off private browsing.');

export const canReload = () => !document.querySelector('dialog[open]') && !timer.current() && !document.activeElement?.matches('input, textarea, select') && document.body.dataset.view === 'month';
