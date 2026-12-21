import { TYPES } from './data.js';
import { h, icon } from './dom.js';
import { draggable } from './dnd.js';
import * as store from './store.js';
import { clock, move, num } from './logic.js';

const { library, settings, exById, nameOf } = store;
const TAGS = [...TYPES.map((t) => ({ id: t.id, name: t.short === 'Mob' ? 'Mobility' : t.short === 'BJJ' ? 'Jiu jitsu' : t.short })), { id: 'abs', name: 'Abs' }];

export const itemText = (it) => {
  const n = it.amount == null ? '' : it.unit === 'sec' ? `${it.amount} sec ` : `${it.amount} × `;
  return `${n}${nameOf(it.exId, it.name)}${it.weight != null ? `, ${it.weight} lb` : ''}`;
};

/** Open a bottom sheet. `fill(done)` returns its contents. */
export function sheet(title, fill, { action, onclose } = {}) {
  const dlg = h('dialog.sheet', { 'aria-label': title });
  const done = () => dlg.close();
  const body = h('div.body', fill(done));
  dlg.append(h('header', h('h2', title), h('button.icon', { type: 'button', 'aria-label': 'Close', onclick: done }, icon('close'))), body);
  if (action) dlg.append(h('footer', h('button.main', { type: 'button', onclick: () => action.run(done) }, action.label)));
  dlg.addEventListener('close', () => { dlg.remove(); onclose?.(); });
  let downOutside = false;
  dlg.addEventListener('pointerdown', (e) => { downOutside = e.target === dlg; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && downOutside) done(); });
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, body, done };
}

function stepper(label, value, { step = 15, min = 0, max = 900, show = clock, onchange }) {
  const out = h('output', show(value));
  const go = (by) => { value = Math.min(max, Math.max(min, value + by)); out.textContent = show(value); onchange(value); };
  return h('div.stepper', { role: 'group', 'aria-label': label }, h('span', label),
    h('button', { type: 'button', 'aria-label': `Less: ${label}`, onclick: () => go(-step) }, '−'), out,
    h('button', { type: 'button', 'aria-label': `More: ${label}`, onclick: () => go(step) }, '+'));
}

function toggle(label, on, onchange, small) {
  return h('label.toggle', h('span', label, small && h('small', small)), h('input', { type: 'checkbox', role: 'switch', checked: on, onchange: (e) => onchange(e.target.checked) }));
}

export function editExercise(ex, after = () => {}) {
  const isNew = !ex.id;
  const d = { name: ex.name || '', tags: [...(ex.tags || [])], unit: ex.unit || 'reps', rest: ex.rest };
  const problem = h('p.problem', { role: 'alert' });
  const name = h('input', { id: 'e-name', value: d.name, autocomplete: 'off', maxlength: 80 });
  sheet(isNew ? 'New exercise' : d.name, (done) => [
    h('label.field', h('span', 'Name'), name),
    h('fieldset.tags', h('legend', 'Show it under'), TAGS.map((t) => h('label', { 'data-t': t.id }, h('input', { type: 'checkbox', checked: d.tags.includes(t.id), onchange: (e) => {
      d.tags = e.target.checked ? [...d.tags, t.id] : d.tags.filter((x) => x !== t.id);
    } }), h('span', t.name)))),
    h('fieldset.tags', h('legend', 'Count each set in'), [['reps', 'Reps'], ['sec', 'Seconds']].map(([v, t]) => h('label', h('input', { type: 'radio', name: 'unit', checked: d.unit === v, onchange: () => { d.unit = v; } }), h('span', t)))),
    stepper('Rest after a set', d.rest ?? settings.rest, { onchange: (v) => { d.rest = v; } }),
    problem,
    !isNew && h('button.row.danger', { type: 'button', onclick: () => { ex.hidden = !ex.hidden; store.saveLibrary(); done(); after(ex); } }, ex.hidden ? 'Show in the exercise list again' : 'Hide from the exercise list'),
  ], { action: { label: isNew ? 'Add exercise' : 'Save exercise', run: (done) => {
    d.name = name.value.trim();
    if (!d.name) { problem.textContent = 'Give the exercise a name.'; name.focus(); return; }
    if (library.exercises.some((x) => x !== ex && !x.hidden && x.name.toLowerCase() === d.name.toLowerCase())) { problem.textContent = 'You already have an exercise with that name.'; name.focus(); return; }
    if (d.rest == null) delete d.rest;
    if (isNew) { ex = { id: store.uid(), ...d }; library.exercises.push(ex); } else Object.assign(ex, d);
    store.saveLibrary(); done(); after(ex);
  } } });
  if (isNew) name.focus();
}

/**
 * Edit a saved circuit (or make one), or with `today` the copy inside a workout.
 */
export function editCircuit(c, { today = false, done: after = () => {} } = {}) {
  const isNew = !c;
  const d = c ? { name: c.name, rounds: c.rounds, rest: c.rest, items: structuredClone(c.items) } : { name: '', rounds: 3, rest: 60, items: [] };
  const name = h('input', { id: 'c-name', value: d.name, autocomplete: 'off', maxlength: 60, placeholder: 'Core circuit' });
  const problem = h('p.problem', { role: 'alert' });
  const list = h('ol.moves');
  let body;
  const draw = () => {
    list.replaceChildren(...d.items.map((it, i) => {
      const title = nameOf(it.exId, it.name);
      const shift = (to) => { d.items = move(d.items, i, to); draw(); };
      const grip = h('button.grip', { type: 'button', 'aria-label': `Move ${title}`, onkeydown: (e) => {
        if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); shift(i - 1); list.children[i - 1].querySelector('.grip').focus(); }
        if (e.key === 'ArrowDown' && i < d.items.length - 1) { e.preventDefault(); shift(i + 2); list.children[i + 1].querySelector('.grip').focus(); }
      } }, icon('grip'));
      const li = h('li', grip, h('b', title),
        h('button.icon', { type: 'button', 'aria-label': `Remove ${title}`, onclick: () => { d.items.splice(i, 1); draw(); } }, icon('close')),
        h('div.nums',
          h('input', { inputmode: 'decimal', value: it.amount ?? '', 'aria-label': `${title}, amount`, onfocus: (e) => e.target.select(), oninput: (e) => { it.amount = num(e.target.value); } }),
          h('select', { 'aria-label': `${title}, reps or seconds`, onchange: (e) => { it.unit = e.target.value; } }, h('option', { value: 'reps', selected: it.unit !== 'sec' }, 'reps'), h('option', { value: 'sec', selected: it.unit === 'sec' }, 'sec')),
          h('input', { inputmode: 'decimal', value: it.weight ?? '', placeholder: '0', 'aria-label': `${title}, pounds`, onfocus: (e) => e.target.select(), oninput: (e) => { it.weight = num(e.target.value); } }),
          h('span', 'lb')));
      draggable(grip, { lift: 'any', list, scroller: body || list, rows: () => [...list.querySelectorAll('li')], source: () => li, onDrop: shift });
      return li;
    }));
  };
  const add = h('select', { 'aria-label': 'Add an exercise to the circuit', onchange: (e) => {
    const ex = exById(e.target.value);
    if (ex) d.items.push({ exId: ex.id, name: ex.name, amount: ex.unit === 'sec' ? 45 : 15, unit: ex.unit, weight: null });
    fillAdd(); draw();
  } });
  const fillAdd = () => {
    const vis = library.exercises.filter((e) => !e.hidden).sort((a, b) => a.name.localeCompare(b.name));
    const group = (label, xs) => { const g = h('optgroup', { label }); g.append(...xs.map((x) => h('option', { value: x.id }, x.name))); return g; };
    add.replaceChildren(h('option', { value: '' }, 'Add an exercise'), group('Abs', vis.filter((e) => e.tags.includes('abs'))), group('Everything else', vis.filter((e) => !e.tags.includes('abs'))));
    add.value = '';
  };
  fillAdd();
  const s = sheet(isNew ? 'New circuit' : today ? 'Change for today' : d.name, (done) => [
    today && h('p.hint', 'This changes only this workout. Your saved circuit stays as it is.'),
    h('label.field', h('span', 'Name'), name),
    list, h('div.addmove', add),
    stepper('Rounds', d.rounds, { step: 1, min: 1, max: 20, show: String, onchange: (v) => { d.rounds = v; } }),
    stepper('Rest between rounds', d.rest, { onchange: (v) => { d.rest = v; } }),
    problem,
    !isNew && !today && h('button.row.danger', { type: 'button', onclick: () => { c.hidden = !c.hidden; store.saveLibrary(); done(); after(c); } }, c.hidden ? 'Show in the abs list again' : 'Hide from the abs list'),
  ], { action: { label: today ? 'Use for today' : 'Save circuit', run: (done) => {
    d.name = name.value.trim();
    if (!d.name) { problem.textContent = 'Give the circuit a name.'; name.focus(); return; }
    if (!d.items.length) { problem.textContent = 'Add at least one exercise.'; add.focus(); return; }
    if (!today) {
      if (isNew) { c = { id: store.uid(), ...d }; library.circuits.push(c); } else Object.assign(c, d);
      store.saveLibrary();
    }
    done(); after(today ? d : c);
  } } });
  body = s.body;
  draw();
}

export function openLibrary(after) {
  const list = h('div');
  const draw = () => {
    const row = (name, small, fn, hidden) => h('button.row', { type: 'button', 'data-hidden': hidden, onclick: fn }, h('span', name), h('small', small));
    const tagText = (e) => (e.hidden ? 'Hidden' : TAGS.filter((t) => e.tags.includes(t.id)).map((t) => t.name).join(', '));
    list.replaceChildren(
      h('h3', 'Circuits'),
      ...library.circuits.map((c) => row(c.name, c.hidden ? 'Hidden' : `${c.rounds} × ${c.items.length} ${c.items.length === 1 ? 'exercise' : 'exercises'}`, () => editCircuit(c, { done: draw }), c.hidden)),
      h('button.row.add', { type: 'button', onclick: () => editCircuit(null, { done: draw }) }, icon('plus'), 'New circuit'),
      h('h3', 'Exercises'),
      h('button.row.add', { type: 'button', onclick: () => editExercise({ tags: [] }, draw) }, icon('plus'), 'New exercise'),
      ...library.exercises.slice().sort((a, b) => !!a.hidden - !!b.hidden || a.name.localeCompare(b.name)).map((e) => row(e.name, tagText(e), () => editExercise(e, draw), e.hidden)));
  };
  draw();
  sheet('Exercises and circuits', () => list, { onclose: after });
}

export function openSettings({ backUp, exportCsv, restore, library: showLibrary }) {
  const problem = h('p.problem', { role: 'alert' });
  const when = h('small');
  const paintWhen = () => { when.textContent = settings.lastBackup ? `Last one ${new Date(settings.lastBackup).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'None yet'; };
  paintWhen();
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  sheet('Settings', (done) => {
    file.onchange = async () => {
      if (!file.files[0]) return;
      try { await restore(file.files[0]); done(); } catch (e) { problem.textContent = e.message; file.value = ''; }
    };
    return [
      h('button.row', { type: 'button', onclick: () => { done(); showLibrary(); } }, h('span', 'Exercises and circuits'), icon('next')),
      stepper('Usual rest', settings.rest, { min: 15, onchange: (v) => { settings.rest = v; store.saveSettings(); } }),
      toggle('Sound when rest ends', settings.sound, (v) => { settings.sound = v; store.saveSettings(); }, 'Needs the app open and silent mode off'),
      h('h3', 'Your data'),
      h('p.hint', 'Workouts are saved only on this device. Keep a backup file somewhere else, such as iCloud Drive.'),
      h('button.row', { type: 'button', onclick: async () => { if (await backUp()) paintWhen(); } }, h('span', 'Save a backup'), when),
      h('button.row', { type: 'button', onclick: () => file.click() }, h('span', 'Restore a backup'), h('small', 'Adds to what is here')),
      h('button.row', { type: 'button', onclick: exportCsv }, h('span', 'Export a spreadsheet'), h('small', 'CSV, one row per set')),
      file, problem,
      h('p.hint', `Version ${window.SPLIT_BUILD || 'development'}`),
    ];
  });
}
